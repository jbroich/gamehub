import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { PublicLobby } from "../../api/hub";
import {
  createEmptyAnswer,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { startArcadeSocket } from "../../test/lobbySocket";
import { LanguageProvider } from "../../i18n/language";
import { ArcadeActions } from "./ArcadeActions";
import { ArcadeMusic } from "./ArcadeMusic";
import { WalkReporter } from "./WalkReporter";

// jsdom has no WebGL, so these tests see the arcade without 3D. How it looks
// and how players walk is tested in world.test.ts and in a real browser.

const walkCall = "PUT /arcade/visitors/me/walk";
const jonas = { userId: "id-of-jonas", displayName: "jonas" };
const lea = { userId: "id-of-lea", displayName: "lea" };
const standing = { x: 0, z: 0, targetX: 0, targetZ: 0, gestureCount: 0 };

const quiz = {
  slug: "quiz",
  name: "Quiz Battle",
  description: "",
  developerName: "dev",
  version: "1.0.0",
  minPlayers: 2,
  maxPlayers: 8,
  hasImage: false,
};

const lobbyOfJonas: PublicLobby = {
  id: "lobby-1",
  status: "OPEN",
  yours: false,
  game: { slug: "quiz", name: "Quiz Battle", maxPlayers: 8, hasImage: false },
  members: [{ ...jonas, host: true }],
};

function startArcade() {
  const hub = startHub();
  hub.answers["GET /games"] = () =>
    Response.json([quiz, { ...quiz, slug: "darts", name: "Space Darts" }]);
  hub.answers[walkCall] = createEmptyAnswer;
  return hub;
}

const findGroup = async (title: string) => {
  const heading = await screen.findByRole("heading", { name: title });
  const group = heading.closest("section");
  if (!group) throw new Error(`Nothing below ${title}`);
  return within(group);
};

afterEach(() => vi.useRealTimers());

test("the start page leads into the arcade and back", async () => {
  startArcade();
  startArcadeSocket();
  openPage("/");

  fireEvent.click(await screen.findByRole("link", { name: "Into the arcade" }));

  expect(
    await screen.findByRole("heading", { name: "Arcade" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "To the list of games" }));
  expect(
    await screen.findByRole("heading", { name: "All games" }),
  ).toBeInTheDocument();
});

test("players see who is in the arcade and who is only online", async () => {
  startArcade();
  const arcadeSocket = startArcadeSocket({ elsewhere: [jonas] });
  openPage("/arcade");

  const elsewhere = await findGroup("Online, but not here");
  expect(await elsewhere.findByText("jonas")).toBeInTheDocument();
  const here = await findGroup("In the arcade");
  expect(here.getByText("Nobody else is here right now.")).toBeInTheDocument();

  await arcadeSocket.send({
    visitors: [{ ...jonas, ...standing }],
    elsewhere: [lea],
  });

  expect(here.getByText("jonas")).toBeInTheDocument();
  expect(elsewhere.getByText("lea")).toBeInTheDocument();
  expect(elsewhere.queryByText("jonas")).not.toBeInTheDocument();
});

test("a game can be chosen and played with others", async () => {
  const hub = startArcade();
  hub.answers["GET /lobbies"] = () => Response.json([lobbyOfJonas]);
  startArcadeSocket();
  openPage("/arcade");

  fireEvent.click(await screen.findByRole("radio", { name: /Space Darts/ }));
  const games = await findGroup("Choose a game");
  expect(getButton("Open lobby: Space Darts")).toBeInTheDocument();
  expect(
    games.queryByRole("button", { name: "Join jonas" }),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("radio", { name: /Quiz Battle/ }));
  expect(getButton("Open lobby: Quiz Battle")).toBeInTheDocument();
  expect(
    await games.findByRole("button", { name: "Join jonas" }),
  ).toBeInTheDocument();
});

test("however many games there are, players find the right one", async () => {
  const hub = startArcade();
  hub.answers["GET /games"] = () =>
    Response.json(
      Array.from({ length: 300 }, (_, index) => ({
        ...quiz,
        slug: `game-${index}`,
        name: `Game ${index}`,
        maxPlayers: index === 123 ? 20 : 8,
      })),
    );
  startArcadeSocket();
  openPage("/arcade");

  fireEvent.change(await screen.findByRole("searchbox"), {
    target: { value: "game 12" },
  });
  expect(screen.getAllByRole("radio")).toHaveLength(11);

  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "15" } });
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  fireEvent.click(getButton("Surprise me"));
  expect(getButton("Open lobby: Game 123")).toBeInTheDocument();

  // What does not fit anymore is not chosen anymore either.
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "x" } });
  expect(
    screen.getByText("No games match this selection."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Open lobby: Game 123" }),
  ).not.toBeInTheDocument();
  fireEvent.click(getButton("Show all games"));
  expect(screen.getAllByRole("radio")).toHaveLength(300);
});

test("open lobbies are listed, and the own one is not", async () => {
  const hub = startArcade();
  hub.answers["GET /lobbies"] = () =>
    Response.json([
      lobbyOfJonas,
      {
        ...lobbyOfJonas,
        id: "lobby-2",
        yours: true,
        members: [{ ...lea, host: true }],
      },
    ]);
  startArcadeSocket();
  openPage("/arcade");

  expect(await findButton("Join jonas")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Join lea" }),
  ).not.toBeInTheDocument();
});

test("without 3D, the page says so and everything else works", async () => {
  startArcade();
  startArcadeSocket();
  openPage("/arcade");

  expect(await screen.findByText(/cannot show the arcade in 3D/)).toBeVisible();
  expect(screen.queryByRole("application")).not.toBeInTheDocument();
});

test("whoever hides that they are online learns that nobody sees them", async () => {
  startArcade();
  const arcadeSocket = startArcadeSocket({ visible: false });
  openPage("/arcade");

  expect(await screen.findByText(/You are invisible/)).toBeInTheDocument();
  await arcadeSocket.send({ visible: true });
  expect(screen.queryByText(/You are invisible/)).not.toBeInTheDocument();
});

test("an arcade without games is not a dead end", async () => {
  const hub = startArcade();
  hub.answers["GET /games"] = () => Response.json([]);
  startArcadeSocket();
  openPage("/arcade");

  expect(
    await screen.findByText("There are no games here yet."),
  ).toBeInTheDocument();
});

test("a lost connection is mentioned, and the hub then learns the place again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const hub = startArcade();
  const arcadeSocket = startArcadeSocket({ elsewhere: [jonas] });
  openPage("/arcade");
  expect(await screen.findByText("jonas")).toBeInTheDocument();
  await vi.waitFor(() => expect(hub.calls).toContain(walkCall));
  hub.calls.length = 0;

  arcadeSocket.isReachable = false;
  await arcadeSocket.close();
  await act(() => vi.advanceTimersByTimeAsync(6_000));
  expect(screen.getByText(/connection is interrupted/)).toBeInTheDocument();
  expect(screen.getByText("jonas")).toBeInTheDocument();
  expect(hub.calls).not.toContain(walkCall);

  arcadeSocket.isReachable = true;
  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(
    screen.queryByText(/connection is interrupted/),
  ).not.toBeInTheDocument();
  expect(hub.calls).toContain(walkCall);
});

test("only the newest walk is sent, and never two at the same time", async () => {
  vi.useFakeTimers();
  let place = 0;
  const sentPlaces: number[] = [];
  const reporter = new WalkReporter(
    () => ({ ...standing, targetX: place }),
    async ({ targetX }) => {
      sentPlaces.push(targetX);
      if (targetX === 0) throw new Error("The hub is not there");
    },
  );

  void reporter.report();
  for (place = 1; place < 5; place++) void reporter.report();
  expect(sentPlaces).toEqual([0]);

  await vi.advanceTimersByTimeAsync(1_000);
  expect(sentPlaces).toEqual([0, 5]);
});

test("whoever has no keyboard has a button for everything the robot can do", () => {
  const handleGesture = vi.fn();
  render(
    <LanguageProvider>
      <ArcadeActions onGesture={handleGesture} />
    </LanguageProvider>,
  );
  for (const name of ["Wave", "Dance", "Laugh", "Jump"]) {
    fireEvent.click(getButton(name));
  }
  expect(handleGesture.mock.calls.flat()).toEqual([
    "WAVE",
    "DANCE",
    "LAUGH",
    "JUMP",
  ]);
});

test("the music stops for good when somebody turns it off", () => {
  const play = vi
    .spyOn(HTMLMediaElement.prototype, "play")
    .mockResolvedValue(undefined);
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, "pause")
    .mockReturnValue(undefined);
  const openMusic = () =>
    render(
      <LanguageProvider>
        <ArcadeMusic musicUrl="/music.mp3" />
      </LanguageProvider>,
    );

  const { unmount } = openMusic();
  expect(play).toHaveBeenCalled();
  expect(getButton("Music")).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(getButton("Music"));
  expect(pause).toHaveBeenCalled();
  unmount();

  play.mockClear();
  const { container } = openMusic();
  // It is a large file, and mobile data costs money.
  expect(container.querySelector("audio")).toHaveAttribute("preload", "none");
  fireEvent.pointerDown(document.body);
  expect(play).not.toHaveBeenCalled();
  fireEvent.click(getButton("Music"));
  expect(play).toHaveBeenCalled();
  vi.restoreAllMocks();
});
