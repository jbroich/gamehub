import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import type { CatalogGame } from "../../api/hub";
import {
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket } from "../../test/lobbySocket";

const quiz: CatalogGame = {
  slug: "quiz",
  name: "Quiz Battle",
  description: "Who knows more?",
  hasImage: false,
  version: "1.0.0",
  minPlayers: 2,
  maxPlayers: 8,
};

const joinCall = "POST /lobbies/join";
const createCall = "POST /lobbies";

/** A hub that lets everyone into the same lobby. */
function startHubWithLobby(options: { isLoggedIn?: boolean } = {}) {
  const hub = startHub(options);
  const lobby = createLobbyDetails();
  startLobbySocket(lobby);
  hub.answers["GET /games"] = () => Response.json([quiz]);
  hub.answers["GET /games/quiz"] = () => Response.json(quiz);
  hub.answers["GET /me/lobby"] = () => Response.json(lobby);
  hub.answers[createCall] = () => Response.json(lobby, { status: 201 });
  hub.answers[joinCall] = () => Response.json(lobby);
  return hub;
}

/** Refuses until the player has confirmed that they leave the other lobby. */
function requireConfirmation(
  hub: ReturnType<typeof startHub>,
  call: typeof joinCall | typeof createCall,
) {
  hub.answers[call] = (body) =>
    (body as { leaveCurrentLobby: boolean }).leaveCurrentLobby
      ? Response.json(createLobbyDetails())
      : createProblem(409, "ALREADY_IN_LOBBY");
}

const countCalls = (hub: ReturnType<typeof startHub>, call: string) =>
  hub.calls.filter((earlierCall) => earlierCall === call).length;

const findLobbyPage = () =>
  screen.findByRole("heading", { name: "Members (2 of 8)" });

describe("creating a lobby", () => {
  test.each(["/", "/games/quiz"])(
    "one click opens one for a game on %s, and others can be invited",
    async (address) => {
      const hub = startHubWithLobby();
      const lobby = createLobbyDetails({
        members: [createMember("mia", { host: true, you: true })],
      });
      startLobbySocket(lobby);
      hub.answers["GET /me/lobby"] = () => Response.json(lobby);
      openPage(address);
      fireEvent.click(await findButton("Open lobby: Quiz Battle"));
      expect(
        await screen.findByRole("dialog", { name: "Invite friends" }),
      ).toBeInTheDocument();
      expect(window.location.pathname).toBe("/lobby");
      expect(hub.bodies[createCall]).toEqual({
        gameSlug: "quiz",
        leaveCurrentLobby: false,
      });
    },
  );

  test("a game for one player can start right away", async () => {
    const hub = startHubWithLobby();
    const lobby = createLobbyDetails({
      game: { ...createLobbyDetails().game, minPlayers: 1 },
      members: [createMember("mia", { host: true, you: true, ready: true })],
    });
    startLobbySocket(lobby);
    hub.answers["GET /me/lobby"] = () => Response.json(lobby);
    openPage("/");
    fireEvent.click(await findButton("Open lobby: Quiz Battle"));
    expect(await findButton("Start game")).toBeEnabled();
    // It would cover the button.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("nobody has to invite others into a lobby that has members", async () => {
    startHubWithLobby();
    openPage("/lobby/new");
    fireEvent.click(await findButton("Create lobby"));
    await findLobbyPage();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("one click does not leave another lobby without asking", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/");
    fireEvent.click(await findButton("Open lobby: Quiz Battle"));
    fireEvent.click(await findButton("Leave the other lobby"));
    await findLobbyPage();
    expect(hub.bodies[createCall]).toEqual({
      gameSlug: "quiz",
      leaveCurrentLobby: true,
    });
  });

  test("another game can be chosen", async () => {
    const hub = startHubWithLobby();
    const chess = { ...quiz, slug: "chess", name: "Chess", maxPlayers: 2 };
    hub.answers["GET /games"] = () => Response.json([quiz, chess]);
    openPage("/lobby/new");
    fireEvent.click(await screen.findByRole("radio", { name: /^Chess/ }));
    expect(screen.getByText("2 players · Public")).toBeInTheDocument();
    fireEvent.click(getButton("Create lobby"));
    await findLobbyPage();
    expect(hub.bodies[createCall]).toMatchObject({ gameSlug: "chess" });
  });

  test("the host can make it private before it opens", async () => {
    const hub = startHubWithLobby();
    openPage("/lobby/new");
    fireEvent.click(await findButton("Private"));
    expect(getButton("Private")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(getButton("Create lobby"));
    await findLobbyPage();
    expect(hub.bodies[createCall]).toEqual({
      gameSlug: "quiz",
      privateLobby: true,
      leaveCurrentLobby: false,
    });
  });

  test("whoever is in another lobby is asked first", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/lobby/new");
    fireEvent.click(await findButton("Create lobby"));
    expect(await screen.findByText(/Do you want to leave it/)).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(getButton("Leave the other lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(hub.bodies[createCall]).toEqual({
      gameSlug: "quiz",
      leaveCurrentLobby: true,
    });
  });

  test.each([
    [
      "who is waiting there",
      createLobbyDetails(),
      "You are still in the lobby for Quiz Battle with jonas. Do you want to leave it?",
    ],
    [
      "that a game is running",
      createLobbyDetails({
        status: "IN_GAME",
        members: [
          createMember("mia", { host: true, you: true }),
          createMember("jonas", { connected: false }),
          createMember("lea", { connected: false }),
          createMember("ben", { connected: false }),
        ],
      }),
      "You are still in the lobby for Quiz Battle with jonas, lea and ben. A game is running there. Do you want to leave it?",
    ],
    [
      "nobody who is gone",
      createLobbyDetails({
        members: [
          createMember("mia", { host: true, you: true }),
          createMember("jonas", { connected: false }),
          createMember("lea"),
        ],
      }),
      "You are still in the lobby for Quiz Battle with lea. Do you want to leave it?",
    ],
  ])("the question says %s", async (_, currentLobby, question) => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    hub.answers["GET /me/lobby"] = () => Response.json(currentLobby);
    openPage("/lobby/new");
    fireEvent.click(await findButton("Create lobby"));
    expect(await screen.findByText(question)).toHaveFocus();
  });

  test("the question also comes without knowing the lobby", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    hub.answers["GET /me/lobby"] = failToConnect;
    openPage("/lobby/new");
    fireEvent.click(await findButton("Create lobby"));
    expect(
      await screen.findByText(
        "You are already in another lobby. Do you want to leave it?",
      ),
    ).toHaveFocus();
  });

  test("whoever stays in their lobby can still decide differently", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/lobby/new");
    fireEvent.click(await findButton("Create lobby"));
    fireEvent.click(await findButton("Stay in my lobby"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/lobby/new");
    expect(getButton("Create lobby")).toBeEnabled();
    expect(countCalls(hub, createCall)).toBe(1);
  });

  test("a game that has just disappeared is explained", async () => {
    const hub = startHubWithLobby();
    hub.answers[createCall] = () => createProblem(404, "GAME_NOT_FOUND");
    openPage("/lobby/new");
    fireEvent.click(await findButton("Create lobby"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This game does not exist.",
    );
  });

  test("the current lobby can be reopened from home without another join", async () => {
    const hub = startHubWithLobby();
    openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "To the lobby" }));
    await findLobbyPage();
    expect(hub.calls).not.toContain(joinCall);
    expect(hub.calls).not.toContain(createCall);
  });
});

describe("opening an invitation", () => {
  async function openInvitation() {
    fireEvent.click(await findButton("Open invitation"));
    return screen.findByLabelText("Invite link or code");
  }
  test("leads into the lobby", async () => {
    const hub = startHubWithLobby();
    openPage("/");
    fireEvent.change(await openInvitation(), {
      target: { value: "abcd2345" },
    });
    fireEvent.click(getButton("Join lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(hub.bodies[joinCall]).toEqual({
      inviteCode: "abcd2345",
      leaveCurrentLobby: false,
    });
  });

  test("accepts a pasted link and only sends its code", async () => {
    const hub = startHubWithLobby();
    openPage("/");
    expect(
      screen.queryByLabelText("Invite link or code"),
    ).not.toBeInTheDocument();
    fireEvent.change(await openInvitation(), {
      target: { value: ` ${window.location.origin}/join/ABCD2345?from=test ` },
    });
    fireEvent.click(getButton("Join lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(hub.bodies[joinCall]).toEqual({
      inviteCode: "ABCD2345",
      leaveCurrentLobby: false,
    });
  });

  test("rejects links to other sites before contacting the hub", async () => {
    const hub = startHubWithLobby();
    openPage("/");
    fireEvent.change(await openInvitation(), {
      target: { value: "https://example.org/join/ABCD2345" },
    });
    fireEvent.click(getButton("Join lobby"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /from this GameHub/,
    );
    expect(hub.calls).not.toContain(joinCall);
  });

  test("joining from an empty lobby loads the new members", async () => {
    const hub = startHubWithLobby();
    hub.answers["GET /me/lobby"] = () => createProblem(404, "NOT_IN_LOBBY");
    openPage("/lobby");
    const input = await openInvitation();
    hub.answers["GET /me/lobby"] = () => Response.json(createLobbyDetails());
    fireEvent.change(input, { target: { value: "ABCD2345" } });
    fireEvent.click(getButton("Join lobby"));
    await waitFor(() => expect(input).not.toBeInTheDocument());
    expect(hub.calls).toContain(joinCall);
    expect(await findLobbyPage()).toBeInTheDocument();
  });

  test("a wrong one is explained until it is changed", async () => {
    const hub = startHubWithLobby();
    hub.answers[joinCall] = () => createProblem(404, "INVITE_CODE_INVALID");
    openPage("/");
    const input = await openInvitation();
    fireEvent.change(input, { target: { value: "ABCD2346" } });
    fireEvent.click(getButton("Join lobby"));
    await screen.findByRole("alert");
    expect(input).toHaveAccessibleDescription(/no lobby with this invite code/);
    expect(input).toHaveValue("ABCD2346");

    fireEvent.change(input, { target: { value: "ABCD2345" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("whoever is in another lobby is asked first", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, joinCall);
    openPage("/");
    fireEvent.change(await openInvitation(), {
      target: { value: "ABCD2345" },
    });
    fireEvent.click(getButton("Join lobby"));
    fireEvent.click(await findButton("Leave the other lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(hub.bodies[joinCall]).toEqual({
      inviteCode: "ABCD2345",
      leaveCurrentLobby: true,
    });
  });
});

describe("the invite link", () => {
  test("leads into the lobby without another click", async () => {
    const hub = startHubWithLobby();
    let letIn = () => {};
    hub.answers[joinCall] = () =>
      new Promise((resolve) => {
        letIn = () => resolve(Response.json(createLobbyDetails()));
      });
    openPage("/join/ABCD2345");
    const entriesBefore = window.history.length;
    await waitFor(() => expect(hub.calls).toContain(joinCall));
    expect(screen.getByText("Joining the lobby…")).toBeInTheDocument();

    letIn();
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(hub.bodies[joinCall]).toEqual({
      inviteCode: "ABCD2345",
      leaveCurrentLobby: false,
    });
    expect(window.location.pathname).toBe("/lobby");
    // Back must not join again.
    expect(window.history.length).toBe(entriesBefore);
  });

  test("joins only once, even if React runs every effect twice", async () => {
    const hub = startHubWithLobby();
    openPage("/join/ABCD2345", { isStrict: true });
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(countCalls(hub, joinCall)).toBe(1);
  });

  test("whoever is in another lobby is asked first", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, joinCall);
    openPage("/join/ABCD2345");
    fireEvent.click(await findButton("Leave the other lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(countCalls(hub, joinCall)).toBe(2);
  });

  test("whoever stays gets back to their own lobby", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, joinCall);
    openPage("/join/ABCD2345");
    fireEvent.click(await findButton("Stay in my lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(countCalls(hub, joinCall)).toBe(1);
  });

  test("the other lobby is kept if the new one is full by then", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, joinCall);
    openPage("/join/ABCD2345");
    const confirmButton = await findButton("Leave the other lobby");
    hub.answers[joinCall] = () => createProblem(409, "LOBBY_FULL");
    fireEvent.click(confirmButton);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This lobby is full.",
    );
    expect(confirmButton).not.toBeInTheDocument();
  });

  test.each([
    ["INVITE_CODE_INVALID", 404, "There is no lobby with this invite code"],
    ["REMOVED_FROM_LOBBY", 403, "The host removed you from this lobby"],
  ])("%s leads to the games", async (code, status, explanation) => {
    const hub = startHubWithLobby();
    hub.answers[joinCall] = () => createProblem(status, code);
    openPage("/join/ABCD2345");
    expect(await screen.findByRole("alert")).toHaveTextContent(explanation);
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "To the games" }));
    expect(
      await screen.findByRole("heading", { name: "All games" }),
    ).toBeInTheDocument();
  });

  test.each([
    ["LOBBY_FULL", () => createProblem(409, "LOBBY_FULL"), "is full"],
    [
      "TOO_MANY_ATTEMPTS",
      () => createProblem(429, "TOO_MANY_ATTEMPTS"),
      "wait a minute",
    ],
    ["no connection", failToConnect, "cannot be reached"],
  ])("%s can be tried again", async (_, refuse, explanation) => {
    const hub = startHubWithLobby();
    hub.answers[joinCall] = refuse;
    openPage("/join/ABCD2345");
    expect(await screen.findByRole("alert")).toHaveTextContent(explanation);

    hub.answers[joinCall] = () => Response.json(createLobbyDetails());
    fireEvent.click(getButton("Try again"));
    expect(await findLobbyPage()).toBeInTheDocument();
  });

  test("a login that changed in the meantime does not join by itself", async () => {
    const hub = startHubWithLobby();
    hub.answers[joinCall] = () => createProblem(403, "CSRF_TOKEN_INVALID");
    openPage("/join/ABCD2345");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "login has changed",
    );
    expect(countCalls(hub, joinCall)).toBe(1);
    await waitFor(() => expect(getButton("Try again")).toBeEnabled());
  });
});
