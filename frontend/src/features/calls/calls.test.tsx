import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import type { GameCall, CallablePlayer } from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket, startPlayerSocket } from "../../test/lobbySocket";

const joinCall = "POST /lobbies/lobby-1/join";
const declineCall = "DELETE /me/calls/lobby-1";
const onlineCall = "GET /lobbies/lobby-1/callable-players";

const callOfJonas: GameCall = {
  lobbyId: "lobby-1",
  callerUserId: "id-of-jonas",
  callerName: "jonas",
  gameName: "Quiz Battle",
};

afterEach(() => {
  vi.useRealTimers();
});

describe("a call", () => {
  async function openAnyPage() {
    const hub = startHub();
    hub.answers["GET /me/lobby"] = () => createProblem(404, "NOT_IN_LOBBY");
    const playerSocket = startPlayerSocket();
    openPage("/profile");
    await findButton("Log out");
    await waitFor(() => expect(playerSocket.connections).toHaveLength(1));
    return { hub, playerSocket };
  }

  test("appears on every page and leads into the lobby", async () => {
    const { hub, playerSocket } = await openAnyPage();
    expect(document.title).toBe("GameHub");

    await playerSocket.send([callOfJonas]);

    const calls = screen.getByRole("region", { name: "Invitations" });
    expect(calls).toHaveTextContent("jonas invites you to Quiz Battle.");
    expect(document.title).toBe("(1) GameHub");

    hub.answers[joinCall] = () => Response.json(createLobbyDetails());
    fireEvent.click(within(calls).getByRole("button", { name: "Join" }));
    expect(
      await screen.findByRole("heading", { name: "Lobby" }),
    ).toBeInTheDocument();
    expect(hub.bodies[joinCall]).toEqual({ leaveCurrentLobby: false });

    await playerSocket.send([]);
    expect(calls).toBeEmptyDOMElement();
    expect(document.title).toBe("GameHub");
  });

  test("can be declined", async () => {
    const { hub, playerSocket } = await openAnyPage();
    hub.answers[declineCall] = createEmptyAnswer;
    await playerSocket.send([callOfJonas]);

    fireEvent.click(getButton("Decline"));

    await waitFor(() => expect(hub.calls).toContain(declineCall));
    expect(hub.calls).not.toContain(joinCall);
  });

  test("asks before the player leaves another lobby", async () => {
    const { hub, playerSocket } = await openAnyPage();
    hub.answers[joinCall] = () => createProblem(409, "ALREADY_IN_LOBBY");
    await playerSocket.send([callOfJonas]);

    fireEvent.click(getButton("Join"));

    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "already in another lobby",
    );
  });

  test("still arrives after the connection was lost", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { playerSocket } = await openAnyPage();
    playerSocket.calls = [callOfJonas];
    await playerSocket.close();

    await act(() => vi.advanceTimersByTimeAsync(1_000));

    expect(playerSocket.connections).toHaveLength(2);
    expect(await screen.findByText(/invites you/)).toBeInTheDocument();
  });

  test("visitors have no connection", async () => {
    startHub({ isLoggedIn: false });
    const playerSocket = startPlayerSocket();
    openPage("/");
    await screen.findAllByRole("link", { name: "Log in" });
    expect(playerSocket.connections).toHaveLength(0);
  });
});

describe("the lobby", () => {
  async function openLobby(...players: CallablePlayer[]) {
    const lobby = createLobbyDetails({
      members: [createMember("mia", { host: true, you: true })],
    });
    const hub = startHub();
    hub.answers["GET /me/lobby"] = () => Response.json(lobby);
    hub.answers[onlineCall] = () => Response.json(players);
    startLobbySocket(lobby);
    openPage("/lobby");
    fireEvent.click(await findButton("Invite friends"));
    await screen.findByRole("heading", { name: "Online right now" });
    return hub;
  }

  const jonas: CallablePlayer = {
    userId: "id-of-jonas",
    displayName: "jonas",
    online: true,
  };

  test("shows who is online and calls them with one click", async () => {
    const hub = await openLobby(jonas, {
      userId: "id-of-lea",
      displayName: "lea",
      online: true,
      call: "DECLINED",
    });
    expect(screen.getByText("Has no time right now")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Invite lea" }),
    ).not.toBeInTheDocument();
    const callJonas = "PUT /lobbies/lobby-1/calls/id-of-jonas";
    hub.answers[callJonas] = createEmptyAnswer;
    hub.answers[onlineCall] = () =>
      Response.json([{ ...jonas, call: "WAITING" }]);

    fireEvent.click(getButton("Invite jonas"));

    expect(await screen.findByText("Invited")).toBeInTheDocument();
    expect(hub.calls).toContain(callJonas);
  });

  test("calls everybody at once, even if somebody has just left", async () => {
    const hub = await openLobby(
      jonas,
      { ...jonas, userId: "id-of-lea", displayName: "lea" },
      { ...jonas, userId: "id-of-ben", displayName: "ben", call: "DECLINED" },
      { ...jonas, userId: "id-of-kim", displayName: "kim", online: false },
    );
    const callJonas = "PUT /lobbies/lobby-1/calls/id-of-jonas";
    const callLea = "PUT /lobbies/lobby-1/calls/id-of-lea";
    hub.answers[callJonas] = () => createProblem(409, "PLAYER_NOT_AVAILABLE");
    hub.answers[callLea] = createEmptyAnswer;

    fireEvent.click(getButton("Invite all"));

    await waitFor(() => expect(hub.calls).toContain(callLea));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(hub.calls.filter((call) => call.startsWith("PUT"))).toEqual([
      callJonas,
      callLea,
    ]);
  });

  test("tells apart who only gets a message", async () => {
    await openLobby({ ...jonas, online: false });
    expect(
      screen.getByText("Nobody else is online right now."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Reachable by message" }),
    ).toBeInTheDocument();
    expect(getButton("Invite jonas")).toBeEnabled();
  });

  test("says if the player has left in the meantime", async () => {
    const hub = await openLobby(jonas);
    hub.answers["PUT /lobbies/lobby-1/calls/id-of-jonas"] = () =>
      createProblem(409, "PLAYER_NOT_AVAILABLE");
    hub.answers[onlineCall] = () => Response.json([]);

    fireEvent.click(getButton("Invite jonas"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "not available anymore",
    );
    expect(
      await screen.findByText("Nobody else is online right now."),
    ).toBeInTheDocument();
  });
});

test("players can be invisible", async () => {
  const hub = startHub();
  const saveCall = "PUT /me/online-visibility";
  hub.answers[saveCall] = createEmptyAnswer;
  openPage("/profile");
  const choice = await screen.findByRole("checkbox", {
    name: /^Show that I am online/,
  });
  expect(choice).toBeChecked();
  hub.answers["GET /me/online-visibility"] = () =>
    Response.json({ visible: false });

  fireEvent.click(choice);

  await waitFor(() => expect(choice).not.toBeChecked());
  expect(hub.bodies[saveCall]).toEqual({ visible: false });
});
