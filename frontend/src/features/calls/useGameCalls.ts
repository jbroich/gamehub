import { useEffect, useState } from "react";

import {
  createPlayerSocketUrl,
  type GameCall,
  type PlayerNews,
} from "../../api/hub";

/**
 * The hub closes every connection after a minute at the latest. One that lasts
 * longer is dead, but the browser has not noticed.
 */
const longestConnectionMs = 90_000;
const shortestPauseMs = 1_000;
const longestPauseMs = 30_000;

/**
 * Who calls the player into a lobby right now. The hub always sends all calls,
 * so nothing has to be made up for after an interruption, and nobody has to
 * know about it: without a connection, there is just nothing new.
 */
export function useGameCalls(): GameCall[] {
  const [calls, setCalls] = useState<GameCall[]>([]);

  useEffect(() => {
    let socket: WebSocket | undefined;
    let timer: number | undefined;
    let failedAttempts = 0;

    function disconnect() {
      window.clearTimeout(timer);
      if (!socket) return;
      socket.onmessage = null;
      socket.onclose = null;
      socket.close();
      socket = undefined;
    }

    function connect() {
      disconnect();
      socket = new WebSocket(createPlayerSocketUrl());
      timer = window.setTimeout(connect, longestConnectionMs);
      socket.onmessage = (message: MessageEvent<string>) => {
        failedAttempts = 0;
        setCalls((JSON.parse(message.data) as PlayerNews).calls);
      };
      socket.onclose = () => {
        const pause = Math.min(
          shortestPauseMs * 2 ** failedAttempts++,
          longestPauseMs,
        );
        window.clearTimeout(timer);
        // Not exactly the same for everyone, or all would come back at once.
        timer = window.setTimeout(connect, pause * (0.8 + 0.2 * Math.random()));
      };
    }

    function connectIfNecessary() {
      if (socket?.readyState !== WebSocket.OPEN) connect();
    }

    connect();
    // The old connection may be dead without the browser noticing.
    window.addEventListener("online", connect);
    document.addEventListener("visibilitychange", connectIfNecessary);
    return () => {
      window.removeEventListener("online", connect);
      document.removeEventListener("visibilitychange", connectIfNecessary);
      disconnect();
    };
  }, []);

  return calls;
}
