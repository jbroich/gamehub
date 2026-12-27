import { fireEvent, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import type { CatalogGame } from "../../api/hub";
import {
  createProblem,
  failToConnect,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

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
  expect(tile).toHaveTextContent("2 to 8 players · by Joel");

  fireEvent.click(tile);

  expect(
    await screen.findByRole("heading", { level: 1, name: "Quiz Battle" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/Who knows more/)).toBeInTheDocument();
  expect(screen.getByText("1.0.0")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/games/quiz");
});

test("a game without image, developer and description is complete, too", async () => {
  const game = { ...quiz, description: "", hasImage: false, maxPlayers: 2 };
  delete game.developerName;
  startHubWith(game);
  openPage("/games/quiz");
  expect(await screen.findByText("2 players")).toBeInTheDocument();
  expect(screen.queryByText("Developer")).not.toBeInTheDocument();
  expect(screen.queryByRole("presentation")).not.toBeInTheDocument();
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

test("the shelf cycles through the filtered catalog and opens the selected game", async () => {
  startHubWith(duo, quiz);
  openPage("/");
  fireEvent.click(await screen.findByRole("button", { name: "Surprise me" }));
  const first = screen
    .getByRole("link", { name: "View game" })
    .getAttribute("href");
  fireEvent.click(getButton("Next game"));
  expect(screen.getByRole("link", { name: "View game" })).not.toHaveAttribute(
    "href",
    first,
  );
  fireEvent.click(getButton("Previous game"));
  expect(screen.getByRole("link", { name: "View game" })).toHaveAttribute(
    "href",
    first,
  );
  fireEvent.click(getButton("Close selection"));
  expect(getButton("Surprise me")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Group size"), {
    target: { value: "5" },
  });
  expect(screen.queryByRole("link", { name: /Duo/ })).not.toBeInTheDocument();
  fireEvent.click(getButton("Surprise me"));
  expect(
    screen.queryByRole("button", { name: "Next game" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "View game" }));
  expect(
    await screen.findByRole("heading", { name: quiz.name }),
  ).toBeInTheDocument();
});

test("device favorites survive a visit and combine with search", async () => {
  startHubWith(duo, quiz);
  const { closePage } = openPage("/");
  fireEvent.click(
    await screen.findByRole("button", { name: "Favorite Duo on this device" }),
  );
  closePage();
  openPage("/");
  fireEvent.click(await screen.findByRole("link", { name: "Favorites" }));
  await screen.findByRole("heading", { name: "Favorites" });
  expect(screen.getByRole("link", { name: /Duo/ })).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Quiz Battle/ }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search games"), {
    target: { value: " QUIZ " },
  });
  expect(getButton("Surprise me")).toBeDisabled();
  fireEvent.click(getButton("Show all games"));
  await screen.findByRole("heading", { name: "All games" });
  expect(screen.getByRole("link", { name: /Quiz Battle/ })).toBeInTheDocument();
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
