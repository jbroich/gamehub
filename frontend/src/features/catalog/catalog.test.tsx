import { fireEvent, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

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

const quiz: CatalogGame = {
  slug: "quiz",
  name: "Quiz Battle",
  description: "Who knows more?\nFind out!",
  developerName: "Joel",
  hasImage: true,
  version: "1.0.0",
  minPlayers: 2,
  maxPlayers: 8,
};

function startHubWith(...games: CatalogGame[]) {
  const hub = startHub({ isLoggedIn: false });
  hub.answers["GET /games"] = () => Response.json(games);
  for (const game of games) {
    hub.answers[`GET /games/${game.slug}`] = () => Response.json(game);
  }
  return hub;
}

test("the catalog leads to the details of a game", async () => {
  startHubWith(quiz);
  openPage("/");
  const tile = await screen.findByRole("link", { name: /Quiz Battle/ });
  expect(tile).toHaveTextContent("2–8 players · by Joel");

  fireEvent.click(tile);

  expect(
    await screen.findByRole("heading", { level: 1, name: "Quiz Battle" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/Who knows more/)).toBeInTheDocument();
  expect(
    screen.getByText("2–8 players · by Joel · Version 1.0.0"),
  ).toBeInTheDocument();
  expect(window.location.pathname).toBe("/games/quiz");
});

test("a game without image, developer and description is complete, too", async () => {
  const game = { ...quiz, description: "", hasImage: false, maxPlayers: 2 };
  delete game.developerName;
  startHubWith(game);
  openPage("/games/quiz");
  expect(
    await screen.findByText("2 players · Version 1.0.0"),
  ).toBeInTheDocument();
  expect(document.querySelector("article img")).toBeNull();
  expect(screen.getByText(/not written a description/)).toBeInTheDocument();
});

test("an empty catalog says so", async () => {
  startHubWith();
  openPage("/");
  expect(screen.getAllByRole("status")[0]).toHaveTextContent("Loading");
  expect(
    await screen.findByText(/There are no games here yet/),
  ).toBeInTheDocument();
});

test("a catalog that cannot be loaded can be tried again", async () => {
  const hub = startHubWith(quiz);
  hub.answers["GET /games"] = failToConnect;
  openPage("/");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "cannot be reached",
  );
  hub.answers["GET /games"] = () => Response.json([quiz]);
  fireEvent.click(getButton("Try again"));
  expect(
    await screen.findByRole("link", { name: /Quiz Battle/ }),
  ).toBeInTheDocument();
});

test("a game that does not exist says so", async () => {
  const hub = startHubWith();
  hub.answers["GET /games/gone"] = () => createProblem(404, "GAME_NOT_FOUND");
  openPage("/games/gone");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This game does not exist.",
  );
});
const duo: CatalogGame = {
  ...quiz,
  slug: "duo",
  name: "Duo",
  maxPlayers: 2,
  hasImage: false,
};

test("a surprise is one of the games that fit the group", async () => {
  startHubWith(duo, quiz);
  openPage("/");
  fireEvent.click(await findButton("Search"));
  fireEvent.change(screen.getByLabelText("Group size"), {
    target: { value: "5" },
  });
  expect(screen.queryByRole("link", { name: /Duo/ })).not.toBeInTheDocument();
  fireEvent.click(getButton("Surprise me"));
  expect(
    await screen.findByRole("heading", { level: 1, name: quiz.name }),
  ).toBeInTheDocument();
});

test("device favorites survive a visit and combine with search", async () => {
  startHubWith(duo, quiz);
  const { closePage } = openPage("/");
  fireEvent.click(await findButton("Favorite Duo on this device"));
  closePage();
  openPage("/");
  fireEvent.click(await findButton("Favorites"));
  await screen.findByRole("heading", { name: "Favorites" });
  expect(screen.getByRole("link", { name: /Duo/ })).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Quiz Battle/ }),
  ).not.toBeInTheDocument();
  fireEvent.click(getButton("Search"));
  fireEvent.change(screen.getByLabelText("Search games"), {
    target: { value: " QUIZ " },
  });
  expect(getButton("Surprise me")).toBeDisabled();
  fireEvent.click(getButton("Show all games"));
  await screen.findByRole("heading", { name: "All games" });
  expect(screen.getByRole("link", { name: /Quiz Battle/ })).toBeInTheDocument();
});

test("closing the search shows all games again", async () => {
  startHubWith(duo, quiz);
  openPage("/");
  fireEvent.click(await findButton("Search"));
  const searchField = screen.getByLabelText("Search games");
  expect(searchField).toHaveFocus();
  fireEvent.change(searchField, { target: { value: "quiz" } });
  expect(screen.queryByRole("link", { name: /Duo/ })).not.toBeInTheDocument();
  fireEvent.click(getButton("Search"));
  expect(screen.getByRole("link", { name: /Duo/ })).toBeInTheDocument();
});

test("a player sees who is best in a game this month", async () => {
  const hub = startHub();
  hub.answers["GET /games/quiz"] = () => Response.json(quiz);
  hub.answers["GET /leaderboard?period=MONTH&gameSlug=quiz"] = () =>
    Response.json({
      games: [],
      entries: ["Lea", "Jonas", "Mia", "Ben"].map((displayName, index) => ({
        rank: index + 1,
        displayName,
        look: {},
        points: 40 - index,
        wins: 1,
        sessions: 2,
        you: displayName === "Mia",
      })),
    });
  openPage("/games/quiz");
  await screen.findByRole("heading", { name: "Top 3 this month" });
  const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
  expect(rows.map((row) => row.textContent)).toEqual([
    "1Lea40",
    "2Jonas39",
    "3Mia · you38",
  ]);
});

test("the own lobby is one click away", async () => {
  const hub = startHub();
  hub.answers["GET /me/lobby"] = () =>
    Response.json(
      createLobbyDetails({
        members: [
          createMember("mia", { host: true, you: true }),
          createMember("jonas"),
        ],
      }),
    );
  openPage("/");
  expect(await screen.findByText("jonas is waiting for you")).toBeVisible();
  expect(screen.getByRole("link", { name: "To the lobby" })).toHaveAttribute(
    "href",
    "/lobby",
  );
  expect(screen.getByRole("link", { name: "New lobby" })).toHaveAttribute(
    "href",
    "/lobby/new",
  );
});

test("an unavailable cover keeps the game accessible", async () => {
  startHubWith(quiz);
  openPage("/");
  const tile = await screen.findByRole("link", { name: /Quiz Battle/ });
  const cover = tile.querySelector("img");
  if (!cover) throw new Error("Missing cover");
  fireEvent.error(cover);
  expect(tile.querySelector("img")).toBeNull();
  expect(tile.querySelector(".placeholder")).toHaveTextContent("Q");
  expect(tile).toHaveAccessibleName(/Quiz Battle/);
});
