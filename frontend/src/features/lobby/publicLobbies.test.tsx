import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import type { LobbyDetails, PublicLobby } from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket } from "../../test/lobbySocket";

const listCall = "GET /lobbies";
const joinCall = "POST /lobbies/lobby-1/join";
const visibilityCall = "PUT /lobbies/lobby-1/visibility";

function createPublicLobby(changes: Partial<PublicLobby> = {}): PublicLobby {
  return {
    id: "lobby-1",
    status: "OPEN",
    game: { slug: "quiz", name: "Quiz Battle", maxPlayers: 3, hasImage: false },
    members: [
      { userId: "id-of-jonas", displayName: "jonas", host: true },
      { userId: "id-of-lea", displayName: "lea", host: false },
    ],
    yours: false,
    ...changes,
  };
}

function startHubWithLobbies(...lobbies: PublicLobby[]) {
  const hub = startHub();
  hub.answers[listCall] = () => Response.json(lobbies);
  return hub;
}

const findLobbies = async () =>
  (await screen.findByRole("heading", { name: "Open right now" }))
    .parentElement as HTMLElement;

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
    vi.useRealTimers();
  };
});

describe("the start page", () => {
  test("shows who is waiting and lets the player join", async () => {
    const hub = startHubWithLobbies(createPublicLobby());
    const lobby = createLobbyDetails({
      members: [
        createMember("jonas", { host: true }),
        createMember("mia", { you: true }),
      ],
    });
    startLobbySocket(lobby);
    hub.answers[joinCall] = () => Response.json(lobby);
    hub.answers["GET /me/lobby"] = () => Response.json(lobby);
    openPage("/");

    const lobbies = await findLobbies();
    expect(lobbies).toHaveTextContent("Quiz Battlejonas, lea2 of 3 players");
    fireEvent.click(
      within(lobbies).getByRole("button", { name: "Join jonas" }),
    );

    expect(
      await screen.findByRole("heading", { name: /^Members/ }),
    ).toBeInTheDocument();
    expect(hub.bodies[joinCall]).toEqual({ leaveCurrentLobby: false });
  });

  test("shows nothing if nobody is waiting", async () => {
    const hub = startHubWithLobbies();
    openPage("/");
    await findButton("Log out");
    await waitFor(() => expect(hub.calls).toContain(listCall));
    expect(screen.queryByText("Open right now")).not.toBeInTheDocument();
  });

  test("does not ask for visitors", async () => {
    const hub = startHub({ isLoggedIn: false });
    openPage("/");
    await screen.findAllByRole("link", { name: "Log in" });
    expect(hub.calls).not.toContain(listCall);
  });

  test("a full lobby cannot be joined, the own one can be opened", async () => {
    startHubWithLobbies(
      createPublicLobby({
        members: ["jonas", "lea", "ben"].map((name) => ({
          userId: `id-of-${name}`,
          displayName: name,
          host: name === "jonas",
        })),
      }),
      createPublicLobby({ id: "lobby-2", yours: true }),
    );
    openPage("/");
    const [full, own] = within(await findLobbies()).getAllByRole("listitem");
    expect(full).toHaveTextContent("Full");
    expect(
      within(full as HTMLElement).queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(
      within(own as HTMLElement).getByRole("link", { name: "To your lobby" }),
    ).toHaveAttribute("href", "/lobby");
  });

  test("says that a game is running already", async () => {
    startHubWithLobbies(createPublicLobby({ status: "IN_GAME" }));
    openPage("/");
    expect(await findLobbies()).toHaveTextContent(
      "playing right now, you can join the next session",
    );
  });

  test("asks before the player leaves another lobby", async () => {
    const hub = startHubWithLobbies(createPublicLobby());
    hub.answers[joinCall] = () => createProblem(409, "ALREADY_IN_LOBBY");
    openPage("/");
    fireEvent.click(
      within(await findLobbies()).getByRole("button", { name: "Join jonas" }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("already in another lobby");
    fireEvent.click(getButton("Leave the other lobby"));
    await waitFor(() =>
      expect(hub.bodies[joinCall]).toEqual({ leaveCurrentLobby: true }),
    );
  });

  test("a lobby that is gone disappears", async () => {
    const hub = startHubWithLobbies(createPublicLobby());
    openPage("/");
    const join = within(await findLobbies()).getByRole("button", {
      name: "Join jonas",
    });
    hub.answers[joinCall] = () => createProblem(404, "LOBBY_NOT_PUBLIC");
    hub.answers[listCall] = () => Response.json([]);
    fireEvent.click(join);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "no longer open",
    );
    await waitFor(() =>
      expect(screen.queryByText("Open right now")).not.toBeInTheDocument(),
    );
  });

  test("new lobbies appear on their own", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const hub = startHubWithLobbies();
    openPage("/");
    await findButton("Log out");
    await waitFor(() => expect(hub.calls).toContain(listCall));

    hub.answers[listCall] = () => Response.json([createPublicLobby()]);
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(await findLobbies()).toHaveTextContent("Quiz Battle");

    hub.answers[listCall] = failToConnect;
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(await findLobbies()).toHaveTextContent("Quiz Battle");
  });
});

describe("the lobby", () => {
  async function openLobby(changes: Partial<LobbyDetails> = {}) {
    const lobby = createLobbyDetails(changes);
    const hub = startHub();
    hub.answers["GET /me/lobby"] = () => Response.json(lobby);
    hub.answers[visibilityCall] = createEmptyAnswer;
    const lobbySocket = startLobbySocket(lobby);
    openPage("/lobby");
    await screen.findByRole("heading", { name: /^Members/ });
    await waitFor(() => expect(lobbySocket.countOpen()).toBe(1));
    return { hub, lobby, lobbySocket };
  }

  test("the host makes it private", async () => {
    const { hub, lobby, lobbySocket } = await openLobby();
    const choice = screen.getByRole("checkbox", { name: /^Open lobby/ });
    expect(choice).toBeChecked();

    fireEvent.click(choice);

    await waitFor(() =>
      expect(hub.bodies[visibilityCall]).toEqual({ visibleToAll: false }),
    );
    await lobbySocket.send({ ...lobby, revision: 2, visibility: "PRIVATE" });
    expect(choice).not.toBeChecked();
  });

  test("the others know who can see them", async () => {
    await openLobby({
      members: [
        createMember("jonas", { host: true }),
        createMember("mia", { you: true }),
      ],
    });
    expect(screen.getByText(/^Open lobby: everybody/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  test("whoever is in none finds one there as well", async () => {
    const hub = startHubWithLobbies(createPublicLobby());
    hub.answers["GET /me/lobby"] = () => createProblem(404, "NOT_IN_LOBBY");
    openPage("/lobby");
    expect(await findLobbies()).toHaveTextContent("Quiz Battle");
  });
});
