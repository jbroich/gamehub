import { act } from "@testing-library/react";
import { vi } from "vitest";

import type {
  ArcadeDetails,
  FriendList,
  GameCall,
  LobbyDetails,
  PlayerNews,
} from "../api/hub";

/** The close code of a browser if the connection just breaks. */
const abnormalClosure = 1006;

/**
 * Stands in for the WebSocket of the browser. Like there, nothing happens
 * before the code that opened it has finished.
 */
class FakeWebSocket {
  readyState: number = WebSocket.CONNECTING;
  onmessage: ((message: { data: string }) => void) | null = null;
  onclose: ((closing: { code: number }) => void) | null = null;

  constructor(readonly url: string) {}

  /** The browser ends the connection. */
  close() {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSING;
    queueMicrotask(() => this.end(abnormalClosure));
  }

  receive(content: LobbyDetails | PlayerNews | ArcadeDetails) {
    if (this.readyState !== WebSocket.OPEN) return;
    this.onmessage?.({ data: JSON.stringify(content) });
  }

  end(code: number) {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSED;
    this.onclose?.({ code });
  }
}

/** The side of the hub: decides what becomes of every new connection. */
export function startLobbySocket(lobby: LobbyDetails) {
  const lobbySocket = {
    /** What a new connection gets to see first. */
    lobby,
    /** What happens to new connections. */
    answer: "SEND_LOBBY" as "SEND_LOBBY" | "STAY_SILENT" | "REFUSE",
    /** Every connection so far. */
    connections: [] as FakeWebSocket[],

    countOpen: () =>
      lobbySocket.connections.filter(
        ({ readyState }) => readyState === WebSocket.OPEN,
      ).length,

    /** Something has changed, so everyone gets the new lobby. */
    send: (changes: Partial<LobbyDetails>) =>
      act(async () => {
        lobbySocket.lobby = { ...lobbySocket.lobby, ...changes };
        for (const connection of lobbySocket.connections) {
          connection.receive(lobbySocket.lobby);
        }
      }),

    /** Ends every connection, without a code as if the network was gone. */
    close: (code = abnormalClosure) =>
      act(async () => {
        for (const connection of [...lobbySocket.connections]) {
          connection.end(code);
        }
      }),
  };

  function answerConnection(connection: FakeWebSocket) {
    if (connection.readyState !== WebSocket.CONNECTING) return;
    if (lobbySocket.answer === "REFUSE") {
      connection.end(abnormalClosure);
      return;
    }
    connection.readyState = WebSocket.OPEN;
    if (lobbySocket.answer === "SEND_LOBBY") {
      connection.receive(lobbySocket.lobby);
    }
  }

  replaceWebSocket((connection) => {
    // Every page has another one for the news of the player.
    if (connection.url.endsWith("/ws/me")) return false;
    lobbySocket.connections.push(connection);
    queueMicrotask(() => answerConnection(connection));
    return true;
  });
  return lobbySocket;
}

/** Returns whether the connection is for this side of the hub. */
type ConnectionHandler = (connection: FakeWebSocket) => boolean;

const handlers = new WeakMap<object, ConnectionHandler>();

/** Several can be used together, for example a lobby and the news. */
function replaceWebSocket(handleConnection: ConnectionHandler) {
  const handleOtherConnection = handlers.get(WebSocket);
  function handle(connection: FakeWebSocket): boolean {
    return (
      handleConnection(connection) ||
      (handleOtherConnection?.(connection) ?? false)
    );
  }
  const replacement = Object.assign(
    function openWebSocket(url: string) {
      const connection = new FakeWebSocket(url);
      handle(connection);
      return connection;
    },
    { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 },
  );
  handlers.set(replacement, handle);
  vi.stubGlobal("WebSocket", replacement);
}

/** The side of the hub for the connection that every page has. */
export function startPlayerSocket(calls: GameCall[] = []) {
  const playerSocket = {
    calls,
    friends: { friends: [], received: [], sent: [] } as FriendList,
    isReachable: true,
    connections: [] as FakeWebSocket[],

    send: (newCalls: GameCall[]) =>
      act(async () => {
        playerSocket.calls = newCalls;
        sendNews();
      }),

    sendFriends: (changes: Partial<FriendList>) =>
      act(async () => {
        playerSocket.friends = { ...playerSocket.friends, ...changes };
        sendNews();
      }),

    close: () =>
      act(async () => {
        for (const connection of playerSocket.connections) {
          connection.end(abnormalClosure);
        }
      }),
  };
  const createNews = (): PlayerNews => ({
    userId: "id-of-mia",
    calls: playerSocket.calls,
    friends: playerSocket.friends,
  });
  function sendNews() {
    for (const connection of playerSocket.connections) {
      connection.receive(createNews());
    }
  }
  replaceWebSocket((connection) => {
    if (!connection.url.endsWith("/ws/me")) return false;
    playerSocket.connections.push(connection);
    queueMicrotask(() => {
      if (connection.readyState !== WebSocket.CONNECTING) return;
      if (!playerSocket.isReachable) {
        connection.end(abnormalClosure);
        return;
      }
      connection.readyState = WebSocket.OPEN;
      connection.receive(createNews());
    });
    return true;
  });
  return playerSocket;
}

/** The side of the hub for whoever is in the arcade. */
export function startArcadeSocket(changes: Partial<ArcadeDetails> = {}) {
  const arcadeSocket = {
    arcade: {
      walkingSpeed: 4,
      visible: true,
      visitors: [],
      elsewhere: [],
      ...changes,
    } as ArcadeDetails,
    isReachable: true,
    connections: [] as FakeWebSocket[],

    send: (newChanges: Partial<ArcadeDetails>) =>
      act(async () => {
        arcadeSocket.arcade = { ...arcadeSocket.arcade, ...newChanges };
        for (const connection of arcadeSocket.connections) {
          connection.receive(arcadeSocket.arcade);
        }
      }),

    close: () =>
      act(async () => {
        for (const connection of arcadeSocket.connections) {
          connection.end(abnormalClosure);
        }
      }),
  };
  replaceWebSocket((connection) => {
    if (!connection.url.endsWith("/ws/arcade")) return false;
    arcadeSocket.connections.push(connection);
    queueMicrotask(() => {
      if (connection.readyState !== WebSocket.CONNECTING) return;
      if (!arcadeSocket.isReachable) {
        connection.end(abnormalClosure);
        return;
      }
      connection.readyState = WebSocket.OPEN;
      connection.receive(arcadeSocket.arcade);
    });
    return true;
  });
  return arcadeSocket;
}
