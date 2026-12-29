import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";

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
  test("a player creates one from the page of a game", async () => {
    const hub = startHubWithLobby();
    openPage("/games/quiz");
    fireEvent.click(await findButton("Create lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(window.location.pathname).toBe("/lobby");
    expect(hub.bodies[createCall]).toEqual({
      gameSlug: "quiz",
      leaveCurrentLobby: false,
    });
  });

  test("visitors log in first and come back to the game", async () => {
    startHubWithLobby({ isLoggedIn: false });
    openPage("/games/quiz");
    expect(
      await screen.findByRole("link", { name: "Log in to create a lobby" }),
    ).toHaveAttribute(
      "href",
      "/oauth2/authorization/keycloak?language=en&returnTo=%2Fgames%2Fquiz",
    );
    expect(
      screen.queryByRole("button", { name: "Create lobby" }),
    ).not.toBeInTheDocument();
  });

  test("whoever is in another lobby is asked first", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/games/quiz");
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

  test("whoever stays in their lobby can still decide differently", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/games/quiz");
    fireEvent.click(await findButton("Create lobby"));
    fireEvent.click(await findButton("Stay in my lobby"));
    expect(window.location.pathname).toBe("/games/quiz");
    expect(getButton("Create lobby")).toBeEnabled();
    expect(countCalls(hub, createCall)).toBe(1);
  });

  test("a game that has just disappeared is explained", async () => {
    const hub = startHubWithLobby();
    hub.answers[createCall] = () => createProblem(404, "GAME_NOT_FOUND");
    openPage("/games/quiz");
    fireEvent.click(await findButton("Create lobby"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This game does not exist.",
    );
  });
});

beforeEach(() => {
  // jsdom does not implement native dialogs.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  return () => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  };
});

describe("creating a lobby from the catalog", () => {
  test("a shortcut asks before switching and keeps the selected game", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/");
    fireEvent.click(await findButton("Create lobby for Quiz Battle"));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      /Do you want to leave it/,
    );
    expect(hub.bodies[createCall]).toEqual({
      gameSlug: "quiz",
      leaveCurrentLobby: false,
    });
    fireEvent.click(getButton("Leave the other lobby"));
    expect(await findLobbyPage()).toBeInTheDocument();
    expect(hub.bodies[createCall]).toEqual({
      gameSlug: "quiz",
      leaveCurrentLobby: true,
    });
  });
  test("canceling a quick switch leaves the player in the catalog", async () => {
    const hub = startHubWithLobby();
    requireConfirmation(hub, createCall);
    openPage("/");
    fireEvent.click(await findButton("Create lobby for Quiz Battle"));
    await screen.findByRole("dialog");
    fireEvent.click(getButton("Stay in my lobby"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(countCalls(hub, createCall)).toBe(1);
  });
});

describe("switching while a game is running", () => {
  const onlyMia = [createMember("mia", { host: true, ready: true, you: true })];

  async function askToSwitch(answerWithLobby: () => Response) {
    const hub = startHubWithLobby();
    requireConfirmation(hub, joinCall);
    hub.answers["GET /me/lobby"] = answerWithLobby;
    openPage("/join/ABCD2345");
    return { hub, question: await screen.findByText(/in another lobby/) };
  }

  test("the last one learns that the game ends", async () => {
    const { hub, question } = await askToSwitch(() =>
      Response.json(
        createLobbyDetails({ status: "IN_GAME", members: onlyMia }),
      ),
    );
    expect(question).toHaveTextContent("If you leave it, the game ends.");
    expect(question).toHaveFocus();

    fireEvent.click(getButton("Leave the other lobby"));
    await waitFor(() => expect(countCalls(hub, joinCall)).toBe(2));
    expect(hub.bodies[joinCall]).toEqual({
      inviteCode: "ABCD2345",
      leaveCurrentLobby: true,
    });
  });

  test("everyone else learns that the game goes on", async () => {
    const { question } = await askToSwitch(() =>
      Response.json(createLobbyDetails({ status: "IN_GAME" })),
    );
    expect(question).toHaveTextContent(
      "It goes on as long as somebody is in the lobby.",
    );
    expect(question).not.toHaveTextContent("the game ends");
  });

  test("without a game, nothing is said about one", async () => {
    const { question } = await askToSwitch(() =>
      Response.json(createLobbyDetails({ members: onlyMia })),
    );
    expect(question).toHaveTextContent(
      "You are already in another lobby. Do you want to leave it?",
    );
  });

  test("the question appears even if the hub does not say more", async () => {
    const { question } = await askToSwitch(failToConnect);
    expect(question).toHaveTextContent("Do you want to leave it?");
    expect(getButton("Leave the other lobby")).toBeEnabled();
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

  test("visitors do not see it", async () => {
    startHubWithLobby({ isLoggedIn: false });
    openPage("/");
    await screen.findAllByRole("link", { name: "Log in" });
    expect(
      screen.queryByRole("button", { name: "Open invitation" }),
    ).not.toBeInTheDocument();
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

  test("visitors log in first and come back to the link", async () => {
    const hub = startHubWithLobby({ isLoggedIn: false });
    openPage("/join/ABCD2345");
    expect(
      await screen.findByText(/You have been invited to a lobby/),
    ).toBeInTheDocument();
    // The one in the header must not lose the invitation, either.
    const loginLinks = screen.getAllByRole("link", {
      name: "Log in",
    });
    expect(loginLinks).toHaveLength(2);
    for (const loginLink of loginLinks) {
      expect(loginLink).toHaveAttribute(
        "href",
        "/oauth2/authorization/keycloak?language=en&returnTo=%2Fjoin%2FABCD2345",
      );
    }
    expect(hub.calls).not.toContain(joinCall);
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
