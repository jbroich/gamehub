import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  createProblem,
  failToConnect,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket } from "../../test/lobbySocket";

const interruptedText = "The connection is lost. Trying again…";

beforeEach(() => {
  // The pauses between two attempts are then exactly 500 ms, 1 s, 2 s, ...
  vi.spyOn(Math, "random").mockReturnValue(1);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Also finishes everything that does not have to wait, like answers. */
const passTime = (milliseconds: number) =>
  act(() => vi.advanceTimersByTimeAsync(milliseconds));

async function openLobby({ isStrict = false } = {}) {
  const lobby = createLobbyDetails();
  const hub = startHub();
  hub.answers["GET /me/lobby"] = () => Response.json(lobby);
  const lobbySocket = startLobbySocket(lobby);
  const { closePage } = openPage("/lobby", { isStrict });
  await passTime(0);
  expect(screen.getByText("jonas")).toBeInTheDocument();
  expect(lobbySocket.countOpen()).toBe(1);
  return { hub, lobbySocket, closePage };
}

const isInterruptionShown = () => screen.queryByText(interruptedText) !== null;

describe("while the page is open", () => {
  test("there is one connection to the lobby", async () => {
    const { lobbySocket } = await openLobby();
    expect(lobbySocket.connections[0]?.url).toBe(
      `ws://${window.location.host}/ws/lobbies/lobby-1`,
    );
    await passTime(30_000);
    expect(lobbySocket.connections).toHaveLength(1);
  });

  test("there is only one, even if React runs every effect twice", async () => {
    const { lobbySocket } = await openLobby({ isStrict: true });
    await passTime(30_000);
    expect(lobbySocket.countOpen()).toBe(1);
  });

  test("leaving the page ends it for good", async () => {
    const { lobbySocket } = await openLobby();
    fireEvent.click(screen.getByRole("link", { name: "Games" }));
    await passTime(200_000);
    expect(lobbySocket.countOpen()).toBe(0);
    expect(lobbySocket.connections).toHaveLength(1);
  });

  test("leaving the page also ends waiting for the next attempt", async () => {
    const { lobbySocket, closePage } = await openLobby();
    await lobbySocket.close();
    closePage();
    window.dispatchEvent(new Event("online"));
    await passTime(200_000);
    expect(lobbySocket.connections).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("codes of the hub", () => {
  test("4000 connects again right away, and nobody notices", async () => {
    const { hub, lobbySocket } = await openLobby();
    // Who else is online has nothing to do with the connection.
    const countCalls = () =>
      hub.calls.filter((call) => !call.endsWith("/callable-players")).length;
    const callsBefore = countCalls();
    await lobbySocket.close(4000);
    await passTime(0);
    expect(lobbySocket.countOpen()).toBe(1);
    expect(lobbySocket.connections).toHaveLength(2);
    await passTime(10_000);
    expect(isInterruptionShown()).toBe(false);
    expect(countCalls()).toBe(callsBefore);
  });

  test("4000 before the first lobby does not end in a hectic loop", async () => {
    const { lobbySocket } = await openLobby();
    lobbySocket.answer = "STAY_SILENT";
    await lobbySocket.close(4000);
    await lobbySocket.close(4000);
    expect(lobbySocket.connections).toHaveLength(2);
    await passTime(500);
    expect(lobbySocket.connections).toHaveLength(3);
  });

  test.each([
    [4001, "The host removed you from the lobby."],
    [4002, "The lobby was closed"],
    [4003, "You left the lobby in another window"],
  ])("%i ends the lobby and explains why", async (code, explanation) => {
    const { lobbySocket } = await openLobby();
    await lobbySocket.close(code);
    expect(screen.getByText(new RegExp(explanation))).toHaveFocus();
    expect(
      screen.getByRole("link", { name: "To the games" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("jonas")).not.toBeInTheDocument();

    window.dispatchEvent(new Event("online"));
    await passTime(200_000);
    expect(lobbySocket.connections).toHaveLength(1);
  });

  test("whoever left in another window finds the lobby they are in now", async () => {
    const { hub, lobbySocket } = await openLobby();
    await lobbySocket.close(4003);
    const newLobby = createLobbyDetails({
      id: "lobby-2",
      members: [createMember("mia", { you: true }), createMember("eva")],
    });
    hub.answers["GET /me/lobby"] = () => Response.json(newLobby);
    lobbySocket.lobby = newLobby;
    fireEvent.click(getButton("To my current lobby"));
    await passTime(0);
    expect(
      screen.getByText("eva", { selector: ".lanes .player-name" }),
    ).toBeInTheDocument();
    expect(lobbySocket.connections[1]?.url).toMatch(/lobby-2$/);
  });

  test("the same lobby can start over", async () => {
    const { lobbySocket } = await openLobby();
    await lobbySocket.close(4003);
    fireEvent.click(getButton("To my current lobby"));
    await passTime(0);
    expect(screen.getByText("jonas")).toBeInTheDocument();
    expect(lobbySocket.countOpen()).toBe(1);
  });
});

describe("a lost connection", () => {
  test("a short one is not mentioned, and the lobby is up to date", async () => {
    const { lobbySocket } = await openLobby();
    lobbySocket.lobby = createLobbyDetails({
      members: [
        createMember("mia", { host: true, ready: true, you: true }),
        createMember("eva"),
      ],
    });
    await lobbySocket.close();
    await passTime(499);
    expect(lobbySocket.connections).toHaveLength(1);
    await passTime(1);
    expect(
      screen.getByText("eva", { selector: ".lanes .player-name" }),
    ).toBeInTheDocument();
    await passTime(10_000);
    expect(isInterruptionShown()).toBe(false);
  });

  test("a longer one is shown and disables the actions", async () => {
    const { hub, lobbySocket } = await openLobby();
    lobbySocket.answer = "REFUSE";
    hub.answers["GET /me/lobby"] = failToConnect;
    await lobbySocket.close();
    await passTime(1_999);
    expect(isInterruptionShown()).toBe(false);
    expect(getButton("Remove jonas")).toBeEnabled();

    await passTime(1);
    expect(isInterruptionShown()).toBe(true);
    // The last state stays visible.
    expect(screen.getByText("jonas")).toBeInTheDocument();
    for (const name of ["Remove jonas", "Change game", "Leave lobby"]) {
      expect(getButton(name)).toBeDisabled();
    }

    lobbySocket.answer = "SEND_LOBBY";
    await passTime(5_000);
    expect(isInterruptionShown()).toBe(false);
    expect(getButton("Remove jonas")).toBeEnabled();
  });

  test("the pauses between two attempts grow up to five seconds", async () => {
    const { hub, lobbySocket } = await openLobby();
    lobbySocket.answer = "REFUSE";
    hub.answers["GET /me/lobby"] = failToConnect;
    await lobbySocket.close();
    for (const pause of [500, 1_000, 2_000, 4_000, 5_000, 5_000]) {
      const countBefore = lobbySocket.connections.length;
      await passTime(pause - 1);
      expect(lobbySocket.connections).toHaveLength(countBefore);
      await passTime(1);
      expect(lobbySocket.connections).toHaveLength(countBefore + 1);
    }

    // After it worked, the next pause is short again.
    lobbySocket.answer = "SEND_LOBBY";
    await passTime(5_000);
    expect(lobbySocket.countOpen()).toBe(1);
    const countBefore = lobbySocket.connections.length;
    await lobbySocket.close();
    await passTime(500);
    expect(lobbySocket.connections).toHaveLength(countBefore + 1);
  });

  test.each([
    ["the network is back", () => window.dispatchEvent(new Event("online"))],
    [
      "the page is visible again",
      () => document.dispatchEvent(new Event("visibilitychange")),
    ],
  ])("it is tried right away when %s", async (_, notify) => {
    const { hub, lobbySocket } = await openLobby();
    lobbySocket.answer = "REFUSE";
    hub.answers["GET /me/lobby"] = failToConnect;
    await lobbySocket.close();
    await passTime(10_000);
    lobbySocket.answer = "SEND_LOBBY";
    const countBefore = lobbySocket.connections.length;
    notify();
    await passTime(0);
    expect(isInterruptionShown()).toBe(false);
    // The attempt that was planned does not happen anymore.
    await passTime(10_000);
    expect(lobbySocket.connections).toHaveLength(countBefore + 1);
  });

  test("a working connection stays when the page becomes visible", async () => {
    const { lobbySocket } = await openLobby();
    document.dispatchEvent(new Event("visibilitychange"));
    await passTime(0);
    expect(lobbySocket.connections).toHaveLength(1);
  });

  test("another network gets a new connection, even if the old one looks fine", async () => {
    const { lobbySocket } = await openLobby();
    lobbySocket.lobby = {
      ...lobbySocket.lobby,
      members: [createMember("mia", { host: true, ready: true, you: true })],
    };
    window.dispatchEvent(new Event("online"));
    await passTime(0);
    expect(lobbySocket.connections).toHaveLength(2);
    expect(lobbySocket.countOpen()).toBe(1);
    expect(screen.queryByText("jonas")).not.toBeInTheDocument();
  });

  test("a device without a network shows it soon", async () => {
    const { lobbySocket } = await openLobby();
    lobbySocket.answer = "REFUSE";
    window.dispatchEvent(new Event("offline"));
    await passTime(2_000);
    expect(isInterruptionShown()).toBe(true);
    expect(getButton("Leave lobby")).toBeDisabled();
  });

  test("an answer that never comes does not stop the next attempt", async () => {
    const { hub, lobbySocket } = await openLobby();
    hub.answers["GET /me/lobby"] = () => new Promise<Response>(() => undefined);
    lobbySocket.answer = "REFUSE";
    await lobbySocket.close();
    await passTime(500);
    expect(lobbySocket.connections).toHaveLength(2);

    lobbySocket.answer = "SEND_LOBBY";
    await passTime(6_000);
    expect(lobbySocket.countOpen()).toBe(1);
    expect(isInterruptionShown()).toBe(false);
  });

  test("a connection that stays silent counts as failed", async () => {
    const { lobbySocket } = await openLobby();
    lobbySocket.answer = "STAY_SILENT";
    await lobbySocket.close();
    await passTime(500);
    expect(lobbySocket.countOpen()).toBe(1);
    lobbySocket.answer = "SEND_LOBBY";
    await passTime(4_999);
    expect(isInterruptionShown()).toBe(true);
    expect(lobbySocket.connections).toHaveLength(2);

    await passTime(1_001);
    expect(isInterruptionShown()).toBe(false);
    expect(lobbySocket.connections).toHaveLength(3);
    expect(lobbySocket.countOpen()).toBe(1);
  });

  test("a connection that outlives its login is dead", async () => {
    const { lobbySocket } = await openLobby();
    await passTime(90_000);
    await passTime(500);
    expect(lobbySocket.connections).toHaveLength(2);
    expect(lobbySocket.countOpen()).toBe(1);
  });
});

describe("a refused connection", () => {
  async function refuseConnection(answer: () => Response) {
    const { hub, lobbySocket } = await openLobby();
    lobbySocket.answer = "REFUSE";
    hub.answers["GET /me/lobby"] = answer;
    await lobbySocket.close();
    return { hub, lobbySocket };
  }

  test("the login ended, so it is offered again", async () => {
    const { hub, lobbySocket } = await refuseConnection(() =>
      createProblem(401, "UNAUTHENTICATED"),
    );
    hub.profile = undefined;
    await passTime(500);
    expect(
      screen.getByText(
        "Please log in to see this page. Accounts are by invitation only.",
      ),
    ).toBeInTheDocument();
    const countBefore = lobbySocket.connections.length;
    await passTime(60_000);
    expect(lobbySocket.connections).toHaveLength(countBefore);
  });

  test.each([
    ["in no lobby", () => createProblem(404, "NOT_IN_LOBBY")],
    [
      "in another lobby",
      () => Response.json(createLobbyDetails({ id: "lobby-2" })),
    ],
  ])("the player is %s by now", async (_, answer) => {
    const { lobbySocket } = await refuseConnection(answer);
    await passTime(500);
    expect(
      screen.getByText(/You are no longer in this lobby/),
    ).toBeInTheDocument();
    await passTime(60_000);
    expect(lobbySocket.connections).toHaveLength(2);
  });

  test("the player is still in the lobby, so it is tried again", async () => {
    const { lobbySocket } = await refuseConnection(() =>
      Response.json(createLobbyDetails()),
    );
    await passTime(500);
    lobbySocket.answer = "SEND_LOBBY";
    await passTime(1_000);
    expect(lobbySocket.countOpen()).toBe(1);
  });

  test("an answer that comes too late no longer counts", async () => {
    const { hub, lobbySocket } = await openLobby();
    lobbySocket.answer = "REFUSE";
    let sendAnswer = () => {};
    hub.answers["GET /me/lobby"] = () =>
      new Promise((resolve) => {
        sendAnswer = () => resolve(createProblem(404, "NOT_IN_LOBBY"));
      });
    await lobbySocket.close();
    await passTime(500);
    lobbySocket.answer = "SEND_LOBBY";
    window.dispatchEvent(new Event("online"));
    await passTime(0);
    sendAnswer();
    await passTime(0);
    expect(screen.getByText("jonas")).toBeInTheDocument();
    expect(lobbySocket.countOpen()).toBe(1);
  });
});
