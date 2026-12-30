import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import type {
  LobbyDetails,
  LobbyMember,
  Look,
  SessionDetails,
} from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket } from "../../test/lobbySocket";
import { playTexts } from "./playTexts";

const startCall = "POST /lobbies/lobby-1/start";
const entryCall = "POST /sessions/session-1/ticket";
const joinCall = "POST /lobbies/lobby-1/join-game";
const cancelCall = "POST /sessions/session-1/cancel";
const rewardCall = "GET /me/rewards/session-1";
const gameAddress = "http://gs-1.play.localhost:8088/#gamehub_ticket=code";

type Participation = LobbyMember["participation"];

const createSession = (
  changes: Partial<SessionDetails> = {},
): SessionDetails => ({
  id: "session-1",
  status: "RUNNING",
  rounds: 0,
  joinable: false,
  results: [],
  ...changes,
});

/** Mia is the host and jonas is ready. */
const createMembers = (participation: Participation = "NONE") => [
  createMember("mia", { host: true, ready: true, you: true, participation }),
  createMember("jonas", { ready: true, participation }),
];

/** Mia is a member like others. */
const createMembersOfJonas = (participation: Participation = "NONE") => [
  createMember("jonas", { host: true, ready: true, participation }),
  createMember("mia", { ready: true, you: true, participation }),
];

const createGame = (
  status: "STARTING" | "RUNNING",
  members = createMembers("NOT_ENTERED"),
): Partial<LobbyDetails> => ({
  status: "IN_GAME",
  session: createSession({ status }),
  members,
});

async function openLobby(
  changes: Partial<LobbyDetails> = {},
  {
    isStrict = false,
    looks = [],
  }: { isStrict?: boolean; looks?: { userId: string; look: Look }[] } = {},
) {
  const lobby = createLobbyDetails({ members: createMembers(), ...changes });
  const hub = startHub();
  hub.answers["GET /me/lobby"] = () => Response.json(lobby);
  hub.answers[entryCall] = () => Response.json({ address: gameAddress });
  hub.answers[startCall] = () =>
    Response.json({ id: "session-1", status: "STARTING" }, { status: 202 });
  hub.answers[cancelCall] = createEmptyAnswer;
  const looksCall = `GET /looks?${lobby.members
    .map(({ userId }) => `userIds=${userId}`)
    .sort()
    .join("&")}`;
  hub.answers[looksCall] = () => Response.json(looks);
  hub.answers[rewardCall] = () =>
    Response.json({
      volts: 65,
      newAchievements: ["FIRST_WIN"],
      newGameAchievements: [
        { name: "Know-it-all", description: "Answer everything" },
      ],
    });
  const lobbySocket = startLobbySocket(lobby);
  const { leaveTo } = openPage("/lobby", { isStrict });
  // Or the end of the last game.
  await screen.findByRole("heading", {
    name: /^Members|wins!$|win!$|winners!$/,
  });
  await waitFor(() => expect(lobbySocket.countOpen()).toBe(1));
  return { hub, lobbySocket, leaveTo };
}

describe("starting a game", () => {
  test("the host starts it once everyone is ready", async () => {
    const { hub, lobbySocket } = await openLobby();
    fireEvent.click(getButton("Start game"));
    await waitFor(() => expect(hub.calls).toContain(startCall));

    await lobbySocket.send(createGame("STARTING"));

    expect(await screen.findByText("The game is starting.")).toHaveFocus();
    expect(screen.getByText(/you get into it automatically/)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Start game" }),
    ).not.toBeInTheDocument();
  });

  test.each([
    [
      "somebody is not ready",
      { members: [createMembers()[0], createMember("jonas")] },
      "Almost there Not everyone is ready yet.",
    ],
    [
      "somebody is missing",
      { members: createMembers().slice(0, 1) },
      "Not enough players At least 1 more player is needed.",
    ],
    [
      "the game is disabled",
      { game: { ...createLobbyDetails().game, playable: false } },
      "Game not available This game cannot be played at the moment. The host has to choose another one.",
    ],
  ] as [string, Partial<LobbyDetails>, string][])(
    "it is not possible while %s",
    async (_, changes, explanation) => {
      await openLobby(changes);
      expect(getButton("Start game")).toBeDisabled();
      expect(getButton("Start game")).toHaveAccessibleDescription(explanation);
    },
  );

  test("only the host can do it", async () => {
    await openLobby({ members: createMembersOfJonas() });
    expect(
      screen.queryByRole("button", { name: "Start game" }),
    ).not.toBeInTheDocument();
  });

  test("a refusal is explained", async () => {
    const { hub } = await openLobby();
    hub.answers[startCall] = () => createProblem(409, "LOBBY_NOT_READY");
    fireEvent.click(getButton("Start game"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Not everyone is ready anymore.",
    );
    expect(getButton("Start game")).toBeEnabled();
  });
});

async function finishCountdown() {
  expect(screen.getByText("3")).toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3000);
  });
  vi.useRealTimers();
}

describe("entering a game", () => {
  test("the ticket waits until the game is ready and the countdown finishes", async () => {
    const { hub, lobbySocket, leaveTo } = await openLobby(
      { members: createMembersOfJonas() },
      { isStrict: true },
    );
    await lobbySocket.send(
      createGame("STARTING", createMembersOfJonas("NOT_ENTERED")),
    );
    expect(hub.calls).not.toContain(entryCall);

    vi.useFakeTimers();
    await lobbySocket.send(
      createGame("RUNNING", createMembersOfJonas("NOT_ENTERED")),
    );
    expect(screen.getByText("3")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999);
    });
    expect(screen.getByText("Go!")).toBeInTheDocument();
    expect(hub.calls).not.toContain(entryCall);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    vi.useRealTimers();

    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
    // Whatever else happens in the lobby, only once.
    await lobbySocket.send({ revision: 9 });
    expect(hub.calls.filter((call) => call === entryCall)).toHaveLength(1);
  });

  test("also after the page was opened while it was starting", async () => {
    const { lobbySocket, leaveTo } = await openLobby(createGame("STARTING"));
    vi.useFakeTimers();
    await lobbySocket.send(createGame("RUNNING"));
    await finishCountdown();
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
  });

  test("also if a short interruption hid that it was starting", async () => {
    const { lobbySocket, leaveTo } = await openLobby();
    vi.useFakeTimers();
    await lobbySocket.send(createGame("RUNNING"));
    await finishCountdown();
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
  });

  test("whoever comes back from the game stays in the lobby", async () => {
    const { hub, leaveTo } = await openLobby(
      createGame("RUNNING", createMembers("ENTERED")),
    );
    expect(screen.getByText("The game is running.")).toBeInTheDocument();
    expect(hub.calls).not.toContain(entryCall);

    fireEvent.click(getButton("Back to the game"));

    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
  });

  test("whoever was not there at the start enters with a click", async () => {
    const { leaveTo } = await openLobby(createGame("RUNNING"));
    fireEvent.click(getButton("Enter the game"));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
  });

  test("whoever joined later waits for the next one", async () => {
    const members = [
      createMember("jonas", { host: true, participation: "ENTERED" }),
      createMember("mia", { you: true }),
    ];
    const { hub, lobbySocket } = await openLobby(
      createGame("STARTING", members),
    );
    await lobbySocket.send(createGame("RUNNING", members));
    expect(
      screen.getByText(/You can take part in the next one/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /the game$/ }),
    ).not.toBeInTheDocument();
    expect(hub.calls).not.toContain(entryCall);
  });

  describe("a game that lets players join later", () => {
    const createMembersWithMiaLate = (participation: Participation) => [
      createMember("jonas", { host: true, participation: "ENTERED" }),
      createMember("mia", { you: true, participation }),
    ];
    const createJoinableGame = (status: "STARTING" | "RUNNING") => ({
      ...createGame(status, createMembersWithMiaLate("NONE")),
      session: createSession({ status, joinable: true }),
    });

    test("is joined with a click and entered after the countdown", async () => {
      const { hub, lobbySocket, leaveTo } = await openLobby(
        createJoinableGame("RUNNING"),
      );
      hub.answers[joinCall] = createEmptyAnswer;
      expect(screen.getByText("You can still join.")).toBeInTheDocument();
      expect(hub.calls).not.toContain(joinCall);

      fireEvent.click(getButton("Join the game"));
      await waitFor(() => expect(hub.calls).toContain(joinCall));
      vi.useFakeTimers();
      await lobbySocket.send(
        createGame("RUNNING", createMembersWithMiaLate("NOT_ENTERED")),
      );
      await finishCountdown();

      await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
      expect(
        screen.queryByRole("button", { name: "Join the game" }),
      ).not.toBeInTheDocument();
    });

    test("can be joined before it is ready", async () => {
      await openLobby(createJoinableGame("STARTING"));
      expect(getButton("Join the game")).toBeEnabled();
    });

    test("says so if somebody else was faster", async () => {
      const { hub } = await openLobby(createJoinableGame("RUNNING"));
      hub.answers[joinCall] = () => createProblem(409, "SESSION_FULL");
      fireEvent.click(getButton("Join the game"));
      expect(
        await screen.findByText("There is no free place in this game."),
      ).toBeInTheDocument();
    });

    test("offers nothing to those who take part already", async () => {
      await openLobby({
        ...createGame("RUNNING", createMembersWithMiaLate("ENTERED")),
        session: createSession({ joinable: true }),
      });
      expect(
        screen.queryByRole("button", { name: "Join the game" }),
      ).not.toBeInTheDocument();
      expect(getButton("Back to the game")).toBeEnabled();
    });
  });

  test("the next game is entered automatically, too", async () => {
    const { hub, lobbySocket, leaveTo } = await openLobby(
      createGame("RUNNING", createMembers("ENTERED")),
    );
    hub.answers["POST /sessions/session-2/ticket"] = () =>
      Response.json({ address: gameAddress });
    vi.useFakeTimers();
    await lobbySocket.send({
      status: "IN_GAME",
      session: createSession({ id: "session-2" }),
      members: createMembers("NOT_ENTERED"),
    });
    await finishCountdown();
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
  });

  test("an entry that did not work can be tried again", async () => {
    const { hub, lobbySocket, leaveTo } = await openLobby();
    hub.answers[entryCall] = () => createProblem(500, "INTERNAL_ERROR");
    vi.useFakeTimers();
    await lobbySocket.send(createGame("RUNNING"));
    await finishCountdown();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That did not work",
    );
    hub.answers[entryCall] = () => Response.json({ address: gameAddress });
    fireEvent.click(getButton("Enter the game"));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith(gameAddress));
  });
});

test("whoever is in the game does not look as if they had lost their connection", async () => {
  await openLobby(
    createGame("RUNNING", [
      createMember("mia", { host: true, you: true, participation: "ENTERED" }),
      createMember("jonas", { connected: false, participation: "ENTERED" }),
      createMember("lea", { connected: false, participation: "NOT_ENTERED" }),
    ]),
  );
  const describeMember = (name: string) =>
    screen
      .getAllByRole("listitem")
      .find((member) => member.textContent.startsWith(name))?.textContent;
  expect(describeMember("jonas")).toContain("In the game");
  expect(describeMember("jonas")).not.toContain("Not connected");
  expect(describeMember("lea")).toContain("Not connected");
  // Back in the lobby for a moment.
  expect(describeMember("mia")).not.toContain("In the game");
});

describe("cancelling a game", () => {
  test("while it is starting, one click is enough", async () => {
    const { hub } = await openLobby(createGame("STARTING"));
    fireEvent.click(getButton("Cancel game"));
    await waitFor(() => expect(hub.calls).toContain(cancelCall));
  });

  test("a running one only after a confirmation", async () => {
    const { hub } = await openLobby(createGame("RUNNING"));
    fireEvent.click(getButton("Cancel game"));
    expect(
      screen.getByText(/ends for everyone without a result/),
    ).toHaveFocus();
    expect(hub.calls).not.toContain(cancelCall);
    fireEvent.click(getButton("Keep it running"));
    fireEvent.click(getButton("Cancel game"));
    fireEvent.click(getButton("End it for everyone"));
    await waitFor(() => expect(hub.calls).toContain(cancelCall));
  });

  test("only the host can do it", async () => {
    await openLobby(createGame("RUNNING", createMembersOfJonas("ENTERED")));
    expect(
      screen.queryByRole("button", { name: "Cancel game" }),
    ).not.toBeInTheDocument();
  });

  test("a refusal is explained", async () => {
    const { hub } = await openLobby(createGame("STARTING"));
    hub.answers[cancelCall] = () => createProblem(403, "NOT_THE_HOST");
    fireEvent.click(getButton("Cancel game"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only the host");
  });
});

describe("after a game", () => {
  test("the lobby shows places and points", async () => {
    await openLobby({
      session: createSession({
        status: "COMPLETED",
        results: [
          {
            userId: "id-of-jonas",
            displayName: "jonas",
            placement: 1,
            score: 1987,
            finished: true,
          },
          {
            userId: "id-of-mia",
            displayName: "mia",
            placement: 2,
            score: 0,
            finished: true,
          },
          { placement: 2, finished: false },
        ],
      }),
    });
    expect(
      screen.getByRole("heading", { name: "jonas wins!" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1,987 points")).toBeInTheDocument();
    const placements = screen.getByRole("heading", { name: "Placements" })
      .parentElement as HTMLElement;
    expect(
      within(placements)
        .getAllByRole("listitem")
        .map((place) => place.textContent),
    ).toEqual(["2mia you · 0 points", "2Deleted player Did not finish"]);

    // The next game can start right away.
    fireEvent.click(getButton("Play again!"));
    expect(getButton("Start game")).toBeEnabled();
    fireEvent.click(getButton("Show last game"));
    expect(
      screen.getByRole("heading", { name: "jonas wins!" }),
    ).toBeInTheDocument();
  });

  test("the end is only celebrated once, also after a visit elsewhere", async () => {
    await openLobby({
      session: createSession({
        status: "COMPLETED",
        results: [createResult("jonas")],
      }),
    });
    fireEvent.click(getButton("Play again!"));
    fireEvent.click(screen.getByRole("link", { name: "Achievements" }));
    fireEvent.click(screen.getByRole("link", { name: "Lobby" }));
    expect(
      await screen.findByRole("heading", { name: /^Members/ }),
    ).toBeInTheDocument();
    expect(document.querySelector(".champions")).toBeNull();
  });

  const createResult = (name: string) => ({
    userId: `id-of-${name}`,
    displayName: name,
    placement: 1,
    finished: true,
  });

  test("players see what it brought them", async () => {
    await openLobby({
      session: createSession({
        status: "COMPLETED",
        results: [createResult("mia"), createResult("jonas")],
      }),
    });
    expect(await screen.findByText("+65 volts for you")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "mia & jonas win!" }),
    ).toBeInTheDocument();
    expect(document.querySelectorAll(".champion")).toHaveLength(2);
    expect(screen.getByText("First win")).toBeInTheDocument();
    expect(screen.getByText("Know-it-all")).toBeInTheDocument();
  });

  test("members and results show what players bought", async () => {
    await openLobby(
      {
        session: createSession({
          status: "COMPLETED",
          results: [createResult("mia"), createResult("jonas")],
        }),
      },
      {
        looks: [
          {
            userId: "id-of-jonas",
            look: { title: "TITLE_NIGHT_OWL", picture: "PICTURE_IN_LOVE" },
          },
        ],
      },
    );
    const readRobots = () =>
      [...document.querySelectorAll("main .scene-robot")].map((robot) =>
        robot.getAttribute("src"),
      );
    const robots = ["/robots/classic.svg", "/robots/in-love.svg"];
    await waitFor(() => expect(readRobots()).toEqual(robots));

    fireEvent.click(getButton("Play again!"));
    expect(
      screen.getByText("Night owl", { selector: ".lanes .player-title" }),
    ).toBeInTheDocument();
    expect(readRobots()).toEqual(robots);
  });

  test("the lobby shows the last round while the game goes on", async () => {
    const { hub, lobbySocket } = await openLobby({
      ...createGame("RUNNING", createMembers("ENTERED")),
      session: createSession({
        rounds: 1,
        results: [createResult("mia"), createResult("jonas")],
      }),
    });
    expect(screen.getByText("The game is running.")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Last round (1 played)" }),
    ).toBeInTheDocument();
    expect(getButton("Back to the game")).toBeEnabled();
    const countRewards = () =>
      hub.calls.filter((call) => call === rewardCall).length;
    await waitFor(() => expect(countRewards()).toBe(1));

    await lobbySocket.send({
      session: createSession({ rounds: 2, results: [createResult("jonas")] }),
    });

    expect(
      screen.getByRole("heading", { name: "Last round (2 played)" }),
    ).toBeInTheDocument();
  });

  test("a game without results simply ends", async () => {
    const { hub } = await openLobby({
      ...createGame("RUNNING", createMembers("NONE")),
      status: "OPEN",
      session: createSession({ status: "COMPLETED" }),
    });
    expect(document.querySelector(".champions")).toBeNull();
    expect(screen.getByText("The game is over.")).toBeInTheDocument();
    expect(hub.calls).not.toContain(rewardCall);
  });

  test("the host learns that the rounds count", async () => {
    const rounds = { rounds: 3, results: [createResult("mia")] };
    const { hub, lobbySocket } = await openLobby({
      ...createGame("RUNNING", createMembers("ENTERED")),
      session: createSession(rounds),
    });
    fireEvent.click(getButton("End game"));
    expect(screen.getByText(/Your rounds so far count/)).toBeInTheDocument();
    fireEvent.click(getButton("End it for everyone"));
    await waitFor(() => expect(hub.calls).toContain(cancelCall));

    await lobbySocket.send({
      status: "OPEN",
      session: createSession({
        ...rounds,
        status: "ABORTED",
        endReason: "CANCELLED_BY_HOST",
      }),
    });
    expect(document.querySelector(".champions")).toBeNull();
    expect(screen.getByText("The host ended the game.")).toBeInTheDocument();
    expect(await screen.findByText("+65 volts for you")).toBeInTheDocument();
  });

  test("whoever only watched the lobby gets nothing", async () => {
    const { hub } = await openLobby({
      session: createSession({
        status: "COMPLETED",
        results: [createResult("jonas"), createResult("lea")],
      }),
    });
    expect(hub.calls).not.toContain(rewardCall);
  });

  test.each(Object.entries(playTexts.EN.endReasons))(
    "%s leads to an understandable message",
    async (endReason, message) => {
      await openLobby({
        session: createSession({
          status: "ABORTED",
          endReason: endReason as keyof typeof playTexts.EN.endReasons,
        }),
      });
      expect(screen.getByText(message)).toBeInTheDocument();
      expect(message).not.toContain("_");
    },
  );

  test("the text of the game is shown as a quote and never as HTML", async () => {
    await openLobby({
      session: createSession({
        status: "ABORTED",
        endReason: "ABORTED_BY_GAME",
        abortReason: "<b>Too few</b> players",
      }),
    });
    expect(screen.getByText("<b>Too few</b> players")).toBeInTheDocument();
  });

  test("before the first game, there is nothing to show", async () => {
    await openLobby();
    expect(
      screen.queryByRole("heading", { name: /game$/ }),
    ).not.toBeInTheDocument();
  });
});

test("the game in German", async () => {
  const { hub } = await openLobby(createGame("RUNNING"));
  hub.answers["PATCH /me"] = createEmptyAnswer;
  fireEvent.click(getButton("Deutsch"));
  expect(getButton("Ins Spiel")).toBeInTheDocument();
  expect(getButton("Spiel abbrechen")).toBeInTheDocument();
});
