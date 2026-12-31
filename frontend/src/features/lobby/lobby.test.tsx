import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import type { LobbyDetails } from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket } from "../../test/lobbySocket";

const chess = {
  slug: "chess",
  name: "Chess",
  description: "",
  hasImage: false,
  version: "1.0.0",
  minPlayers: 2,
  maxPlayers: 2,
};

const mia = createMember("mia", { host: true, ready: true, you: true });
/** The same lobby, but jonas is the host and mia a member like others. */
const membersWithoutHostRole = [
  createMember("jonas", { host: true, ready: true }),
  createMember("mia", { you: true }),
];

/** Opens the lobby of mia. */
async function openLobby(changes: Partial<LobbyDetails> = {}) {
  const lobby = createLobbyDetails(changes);
  const hub = startHub();
  hub.answers["GET /me/lobby"] = () => Response.json(lobby);
  hub.answers["GET /games"] = () => Response.json([chess]);
  const lobbySocket = startLobbySocket(lobby);
  openPage("/lobby");
  await screen.findByRole("heading", { name: /^Members/ });
  await waitFor(() => expect(lobbySocket.countOpen()).toBe(1));
  return { hub, lobbySocket };
}

const getMembers = () =>
  within(screen.getAllByRole("list")[0] as HTMLElement).getAllByRole(
    "listitem",
  );

describe("what everyone sees", () => {
  test("only the latest arrival is featured", async () => {
    const { lobbySocket } = await openLobby();
    const members = [mia, createMember("jonas"), createMember("eva")];
    await lobbySocket.send({ members });
    await lobbySocket.send({ members: [...members, createMember("lea")] });
    expect(document.querySelectorAll(".arrival")).toHaveLength(1);
    expect(document.querySelector(".arrival")).toHaveTextContent("lea");
  });
  test("the members in their order, described in words", async () => {
    await openLobby({
      members: [
        mia,
        createMember("jonas", { connected: false }),
        createMember("eva", { ready: true }),
      ],
    });
    expect(
      screen.getByRole("heading", { name: "Members (3 of 8)" }),
    ).toBeInTheDocument();
    const [first, second, third] = getMembers();
    expect(first).toHaveTextContent("mia Host You Ready");
    expect(first).not.toHaveTextContent("Not connected");
    expect(second).toHaveTextContent("jonas Not ready Not connected");
    expect(third).toHaveTextContent("eva Ready");
  });

  test("the game with its players", async () => {
    await openLobby();
    expect(
      screen.getByRole("heading", { name: "Quiz Battle" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 of 8")).toBeInTheDocument();
  });

  test("the preview image of the game, also after another one was chosen", async () => {
    const { game } = createLobbyDetails();
    const { lobbySocket } = await openLobby({
      game: { ...game, hasImage: true },
    });
    const getImage = () => document.querySelector(".arena-cover img");
    expect(getImage()?.getAttribute("src")).toContain("/games/quiz/image");
    await lobbySocket.send({
      game: { ...game, slug: "chess", name: "Chess", hasImage: true },
    });
    expect(getImage()?.getAttribute("src")).toContain("/games/chess/image");
  });

  test.each<[string, Partial<LobbyDetails>]>([
    ["Not everyone is ready yet.", {}],
    ["At least 1 more player is needed.", { members: [mia] }],
    [
      "You are the host. Give the signal!",
      { members: [mia, createMember("jonas", { ready: true })] },
    ],
    ["Whoever joins now waits for the next one.", { status: "IN_GAME" }],
    [
      "This game cannot be played at the moment.",
      { game: { ...createLobbyDetails().game, playable: false } },
    ],
    [
      "This game allows at most 1 players.",
      { game: { ...createLobbyDetails().game, minPlayers: 1, maxPlayers: 1 } },
    ],
  ])("the status: %s", async (status, changes) => {
    await openLobby(changes);
    expect(screen.getByText(new RegExp(status))).toBeInTheDocument();
  });

  test("changes appear, and those of others are announced", async () => {
    const { lobbySocket } = await openLobby();
    const eva = createMember("eva");
    await lobbySocket.send({ members: [mia, createMember("jonas"), eva] });
    expect(screen.getByText("eva is in the lobby now.")).toHaveAttribute(
      "role",
      "status",
    );
    expect(getMembers()).toHaveLength(3);
    expect(document.querySelector(".arrival")).toHaveTextContent("eva");

    // Being ready is visible, but would be too much to listen to.
    await lobbySocket.send({
      members: [mia, createMember("jonas", { ready: true }), eva],
    });
    expect(getMembers()[1]).toHaveTextContent("jonas Ready");
    expect(screen.getByText("eva is in the lobby now.")).toBeInTheDocument();

    await lobbySocket.send({ members: [mia, eva] });
    expect(
      screen.getByText("jonas is no longer in the lobby."),
    ).toBeInTheDocument();
  });

  test("a new name appears, although the revision stays the same", async () => {
    const { lobbySocket } = await openLobby();
    const jonas = createMember("jonas", { displayName: "Jonas the Great" });
    await lobbySocket.send({ members: [mia, jonas] });
    expect(getMembers()[1]).toHaveTextContent("Jonas the Great");
  });

  test("becoming the host is announced and shows what a host can do", async () => {
    const { lobbySocket } = await openLobby({
      members: membersWithoutHostRole,
    });
    expect(
      screen.queryByRole("button", { name: "Change game" }),
    ).not.toBeInTheDocument();
    await lobbySocket.send({ members: [mia, createMember("jonas")] });
    expect(screen.getByText("You are the host now.")).toBeInTheDocument();
    expect(getButton("Remove jonas")).toBeEnabled();
    expect(getButton("Change game")).toBeEnabled();
  });

  test("another host and another game are announced", async () => {
    const { lobbySocket } = await openLobby();
    await lobbySocket.send({
      members: membersWithoutHostRole,
      game: { ...createLobbyDetails().game, slug: "chess", name: "Chess" },
    });
    expect(
      screen.getByText(/jonas is the host now. The game is Chess now/),
    ).toBeInTheDocument();
  });

  test("a player without a lobby can get into one right there", async () => {
    const hub = startHub();
    hub.answers["GET /me/lobby"] = () => createProblem(404, "NOT_IN_LOBBY");
    hub.answers["GET /games"] = () =>
      Response.json([
        { slug: "quiz", name: "Quiz Battle", minPlayers: 2, maxPlayers: 8 },
      ]);
    openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "Lobby" }));
    expect(
      await screen.findByText(/You are not in a lobby right now/),
    ).toBeInTheDocument();
    expect(getButton("Open invitation")).toBeInTheDocument();
    fireEvent.click(await findButton("Create lobby"));
    await waitFor(() =>
      expect(hub.bodies["POST /lobbies"]).toEqual({
        gameSlug: "quiz",
        leaveCurrentLobby: false,
      }),
    );
  });

  test("the lobby in German", async () => {
    localStorage.setItem("gamehub.language", "DE");
    const lobby = createLobbyDetails({ members: membersWithoutHostRole });
    const hub = startHub();
    if (hub.profile) hub.profile.language = "DE";
    hub.answers["GET /me/lobby"] = () => Response.json(lobby);
    startLobbySocket(lobby);
    openPage("/lobby");
    expect(
      await screen.findByRole("heading", { name: "Mitglieder (2 von 8)" }),
    ).toBeInTheDocument();
    expect(getMembers()[1]).toHaveTextContent("mia Du Nicht bereit");
    expect(getButton("Ich bin bereit")).toBeEnabled();
    fireEvent.click(getButton("Freunde einladen"));
    expect(screen.getByLabelText("Einladungslink")).toBeInTheDocument();
    fireEvent.click(getButton("Schließen"));
    fireEvent.click(getButton("Lobby verlassen"));
    expect(screen.getByText(/mit dem Einladungscode wieder/)).toHaveFocus();
  });
});

describe("the invitation", () => {
  /** jsdom has no clipboard, like browsers for pages without https. */
  function stubClipboard(writeText: () => Promise<void>) {
    const clipboard = { writeText: vi.fn(writeText) };
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: clipboard,
    });
    return clipboard;
  }

  async function openInvitation() {
    await openLobby();
    fireEvent.click(getButton("Invite friends"));
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, "clipboard");
    Reflect.deleteProperty(navigator, "share");
  });

  test("shares the direct link and respects dismissal of the share sheet", async () => {
    const clipboard = stubClipboard(() => Promise.resolve());
    const share = vi.fn(() =>
      Promise.reject(new DOMException("Dismissed", "AbortError")),
    );
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    await openInvitation();
    fireEvent.click(getButton("Share link"));
    expect(share).toHaveBeenCalledWith({
      title: "GameHub",
      url: `${window.location.origin}/join/ABCD2345`,
    });
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  test("code and link can be copied", async () => {
    const clipboard = stubClipboard(() => Promise.resolve());
    await openInvitation();
    expect(screen.getByText("ABCD2345")).toBeInTheDocument();

    fireEvent.click(getButton("Copy code"));
    expect(await screen.findByText("The code is copied.")).toBeInTheDocument();
    expect(clipboard.writeText).toHaveBeenLastCalledWith("ABCD2345");

    fireEvent.click(getButton("Copy link"));
    expect(await screen.findByText("The link is copied.")).toBeInTheDocument();
    expect(clipboard.writeText).toHaveBeenLastCalledWith(
      `${window.location.origin}/join/ABCD2345`,
    );
  });

  test.each([
    [
      "refuses",
      () =>
        stubClipboard(() =>
          Promise.reject(new DOMException("Refused", "NotAllowedError")),
        ),
    ],
    ["has no clipboard", () => undefined],
  ])("the link can be selected if the browser %s", async (_, prepare) => {
    prepare();
    await openInvitation();
    fireEvent.click(getButton("Copy link"));
    expect(
      await screen.findByText(/Your browser did not allow copying/),
    ).toBeInTheDocument();
    const linkField = screen.getByLabelText<HTMLInputElement>("Invite link");
    expect(linkField).toHaveFocus();
    expect(linkField).toHaveValue(`${window.location.origin}/join/ABCD2345`);
    expect(linkField.selectionEnd).toBe(linkField.value.length);
  });
});

describe("what every member can do", () => {
  const readyCall = "PUT /lobbies/lobby-1/members/me/ready";
  const leaveCall = "DELETE /lobbies/lobby-1/members/me";

  test("getting ready and changing their mind", async () => {
    const { hub, lobbySocket } = await openLobby({
      members: membersWithoutHostRole,
    });
    hub.answers[readyCall] = createEmptyAnswer;
    fireEvent.click(getButton("I am ready"));
    await waitFor(() => expect(hub.bodies[readyCall]).toEqual({ ready: true }));

    await lobbySocket.send({
      members: [
        createMember("jonas", { host: true, ready: true }),
        createMember("mia", { you: true, ready: true }),
      ],
    });
    fireEvent.click(getButton("Not ready after all"));
    await waitFor(() =>
      expect(hub.bodies[readyCall]).toEqual({ ready: false }),
    );
  });

  test("the host always counts as ready", async () => {
    await openLobby();
    expect(
      screen.queryByRole("button", { name: "I am ready" }),
    ).not.toBeInTheDocument();
  });

  test("a refused change is explained", async () => {
    const { hub } = await openLobby({ members: membersWithoutHostRole });
    hub.answers[readyCall] = () => createProblem(404, "LOBBY_NOT_FOUND");
    fireEvent.click(getButton("I am ready"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You are no longer in this lobby.",
    );
  });

  test("leaving needs a confirmation", async () => {
    const { hub } = await openLobby({ members: membersWithoutHostRole });
    hub.answers[leaveCall] = createEmptyAnswer;
    fireEvent.click(getButton("Leave lobby"));
    expect(screen.getByText(/the invite code gets you back in/)).toHaveFocus();
    fireEvent.click(getButton("Stay in my lobby"));
    expect(hub.calls).not.toContain(leaveCall);

    fireEvent.click(getButton("Leave lobby"));
    fireEvent.click(getButton("Leave now"));
    expect(await screen.findByText("You left the lobby.")).toHaveFocus();
    expect(
      screen.getByRole("link", { name: "To the games" }),
    ).toBeInTheDocument();
  });

  test("a connection that ends first does not look like another window", async () => {
    const { hub, lobbySocket } = await openLobby();
    let confirmLeaving = () => {};
    hub.answers[leaveCall] = () =>
      new Promise((resolve) => {
        confirmLeaving = () => resolve(createEmptyAnswer());
      });
    fireEvent.click(getButton("Leave lobby"));
    fireEvent.click(getButton("Leave now"));
    await lobbySocket.close(4003);
    expect(screen.getByText("You left the lobby.")).toBeInTheDocument();
    confirmLeaving();
    await waitFor(() =>
      expect(screen.getByText("You left the lobby.")).toBeInTheDocument(),
    );
  });

  test("a host learns who takes over", async () => {
    await openLobby({
      members: [createMember("jonas"), mia, createMember("eva")],
    });
    fireEvent.click(getButton("Leave lobby"));
    expect(
      screen.getByText(/jonas has been here the longest/),
    ).toBeInTheDocument();
  });

  test("the last one learns that the lobby is closed", async () => {
    await openLobby({ members: [mia] });
    fireEvent.click(getButton("Leave lobby"));
    expect(screen.getByText(/closed for good/)).toBeInTheDocument();
  });

  test("the last one learns that the running game ends", async () => {
    await openLobby({ members: [mia], status: "IN_GAME" });
    fireEvent.click(getButton("Leave lobby"));
    expect(screen.getByText(/the running game ends/)).toBeInTheDocument();
  });

  test("leaving that did not work can be tried again", async () => {
    const { hub } = await openLobby();
    hub.answers[leaveCall] = () => createProblem(500, "INTERNAL_ERROR");
    fireEvent.click(getButton("Leave lobby"));
    fireEvent.click(getButton("Leave now"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That did not work",
    );
    expect(getButton("Leave now")).toBeEnabled();
  });
});

describe("what the host can do", () => {
  const removeCall = "DELETE /lobbies/lobby-1/members/id-of-jonas";
  const hostCall = "PUT /lobbies/lobby-1/host";
  const gameCall = "PUT /lobbies/lobby-1/game";

  test("removing a player for good", async () => {
    const { hub, lobbySocket } = await openLobby();
    hub.answers[removeCall] = createEmptyAnswer;
    fireEvent.click(getButton("Remove jonas"));
    expect(screen.getByText(/can never come back/)).toHaveFocus();
    fireEvent.click(getButton("Cancel"));
    expect(hub.calls).not.toContain(removeCall);

    fireEvent.click(getButton("Remove jonas"));
    const confirmation = screen.getByText(/can never come back/).parentElement;
    fireEvent.click(
      within(confirmation as HTMLElement).getByRole("button", {
        name: "Remove jonas",
      }),
    );
    expect(await screen.findByText("You removed jonas.")).toHaveFocus();
    await lobbySocket.send({ members: [mia] });
    expect(getMembers()).toHaveLength(1);
  });

  test("handing over the host role", async () => {
    const { hub, lobbySocket } = await openLobby();
    hub.answers[hostCall] = createEmptyAnswer;
    fireEvent.click(getButton("Make host: jonas"));
    const confirmation = screen.getByText(
      /only jonas can give the role back/,
    ).parentElement;
    fireEvent.click(
      within(confirmation as HTMLElement).getByRole("button", {
        name: "Make host: jonas",
      }),
    );
    expect(
      await screen.findByText("You handed over the host role to jonas."),
    ).toHaveFocus();
    expect(hub.bodies[hostCall]).toEqual({ userId: "id-of-jonas" });
    await lobbySocket.send({ members: membersWithoutHostRole });
    expect(
      screen.queryByRole("button", { name: "Remove jonas" }),
    ).not.toBeInTheDocument();
  });

  test("a question disappears together with the member", async () => {
    const { lobbySocket } = await openLobby();
    fireEvent.click(getButton("Remove jonas"));
    await lobbySocket.send({ members: [mia] });
    expect(screen.queryByText(/can never come back/)).not.toBeInTheDocument();
  });

  test("a decision that comes too late is explained", async () => {
    const { hub } = await openLobby();
    hub.answers[hostCall] = () => createProblem(404, "MEMBER_NOT_FOUND");
    fireEvent.click(getButton("Make host: jonas"));
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Make host: jonas",
      })[1] as HTMLElement,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "no longer in the lobby",
    );
  });

  /** The button in the dialog, not the one that opens it. */
  const submitGame = () =>
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Change game",
      }),
    );

  test("choosing another game", async () => {
    const { hub } = await openLobby();
    const quiz = { ...chess, slug: "quiz", name: "Quiz Battle" };
    const bingo = { ...chess, slug: "bingo", name: "Bingo", maxPlayers: 20 };
    hub.answers["GET /games"] = () => Response.json([quiz, chess, bingo]);
    hub.answers[gameCall] = createEmptyAnswer;
    fireEvent.click(getButton("Change game"));
    const choice = await screen.findByRole("group", { name: "New game" });
    expect(choice).toHaveAccessibleDescription(/ready again/);
    // Not the current one.
    expect(
      within(choice)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual(["CChess 2 players", "BBingo 2–20 players"]);

    fireEvent.click(screen.getByRole("radio", { name: /Bingo/ }));
    submitGame();
    expect(await screen.findByText("The game is changed.")).toHaveFocus();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(hub.bodies[gameCall]).toEqual({ gameSlug: "bingo" });
  });

  test("the choice is always the one that is shown", async () => {
    const { hub, lobbySocket } = await openLobby();
    const bingo = { ...chess, slug: "bingo", name: "Bingo", maxPlayers: 20 };
    hub.answers["GET /games"] = () => Response.json([chess, bingo]);
    hub.answers[gameCall] = createEmptyAnswer;
    fireEvent.click(getButton("Change game"));
    expect(await screen.findByRole("radio", { name: /Chess/ })).toBeChecked();

    // The host has already chosen it in another tab.
    const game = { ...lobbySocket.lobby.game, slug: "chess", name: "Chess" };
    await lobbySocket.send({ game });
    expect(screen.getByRole("radio", { name: /Bingo/ })).toBeChecked();
    submitGame();
    await screen.findByText("The game is changed.");
    expect(hub.bodies[gameCall]).toEqual({ gameSlug: "bingo" });
  });

  test("a game that is too small is explained", async () => {
    const { hub } = await openLobby();
    hub.answers[gameCall] = () => createProblem(409, "TOO_MANY_PLAYERS");
    fireEvent.click(getButton("Change game"));
    const choice = await screen.findByRole("group", { name: "New game" });
    submitGame();
    await screen.findByRole("alert");
    expect(choice).toHaveAccessibleDescription(/too many players/);

    fireEvent.click(getButton("Close"));
    expect(choice).not.toBeInTheDocument();
    expect(getButton("Change game")).toBeEnabled();
  });

  test("without another game there is nothing to choose", async () => {
    const { hub } = await openLobby();
    hub.answers["GET /games"] = () => Response.json([]);
    fireEvent.click(getButton("Change game"));
    expect(
      await screen.findByText("There is no other game at the moment."),
    ).toBeInTheDocument();
  });

  test("the game stays while one is running", async () => {
    await openLobby({ status: "IN_GAME" });
    expect(
      screen.queryByRole("button", { name: "Change game" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/once the running one is over/),
    ).toBeInTheDocument();
  });
});

test("a vacant lane opens the invitation until the lobby fills up", async () => {
  const { lobbySocket } = await openLobby();
  fireEvent.click(getButton("Open slot Invite"));
  expect(screen.getByRole("dialog")).toHaveTextContent("Invite friends");
  fireEvent.click(getButton("Close"));
  await lobbySocket.send({
    members: Array.from({ length: 8 }, (_, index) =>
      index === 0 ? mia : createMember("player" + index),
    ),
  });
  expect(screen.queryByRole("button", { name: /Open slot/ })).toBeNull();
  expect(getMembers()).toHaveLength(8);
});
