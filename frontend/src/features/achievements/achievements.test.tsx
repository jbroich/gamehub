import { fireEvent, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

import type { AchievementDetails, PlayedGame } from "../../api/hub";
import {
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

const achievementsCall = "GET /me/achievements";

const firstWin: AchievementDetails = {
  achievement: "FIRST_WIN",
  volts: 50,
  progress: 1,
  target: 1,
  achievedAt: "2026-12-27T12:00:00Z",
};
const regular: AchievementDetails = {
  achievement: "TWENTY_FIVE_SESSIONS",
  volts: 200,
  progress: 12,
  target: 25,
};

function startHubWithAchievements(games: PlayedGame[] = []) {
  const hub = startHub();
  hub.answers[achievementsCall] = () =>
    Response.json({
      volts: 1234,
      achievements: [firstWin, regular],
      voltsPerGameAchievement: 50,
      games,
    });
  return hub;
}

test("shows what was achieved and what is still missing", async () => {
  startHubWithAchievements();
  openPage("/");
  await findButton("Log out");
  fireEvent.click(screen.getByRole("link", { name: "Achievements" }));

  expect(
    await screen.findByText("1 of 2 achieved · 1,234 volts earned"),
  ).toBeInTheDocument();
  const [achieved, missing] = within(screen.getByRole("main")).getAllByRole(
    "listitem",
  );
  expect(achieved).toHaveTextContent("First winWin a sessionAchieved: Dec 27");
  expect(missing).toHaveTextContent("RegularPlay 25 sessions 12 of 25");
  expect(screen.getByRole("progressbar", { name: "Regular" })).toHaveAttribute(
    "value",
    "12",
  );
});

test("shows the achievements of games", async () => {
  startHubWithAchievements([
    {
      slug: "quiz",
      name: "Quiz Battle",
      achievements: [
        {
          id: "all-correct",
          name: "Know-it-all",
          description: "Answer every question correctly",
          achievedAt: "2026-12-27T12:00:00Z",
        },
        { id: "fast", name: "Flash", description: "Answer within a second" },
      ],
    },
  ]);
  openPage("/achievements");
  const section = (
    await screen.findByRole("heading", { name: "Achievements in Quiz Battle" })
  ).closest("section") as HTMLElement;

  expect(section).toHaveTextContent("1 of 2 achieved");
  expect(section).toHaveTextContent("Each one brings 50 volts");
  const [achieved, missing] = within(section).getAllByRole("listitem");
  expect(achieved).toHaveTextContent("Achieved: Dec 27");
  expect(missing).toHaveTextContent("FlashAnswer within a second");
  expect(missing).not.toHaveTextContent("Achieved");
});

test("can be limited to what is still missing", async () => {
  startHubWithAchievements();
  openPage("/achievements");
  await screen.findByRole("heading", { name: "First win" });

  fireEvent.click(getButton("Open"));
  expect(
    screen.queryByRole("heading", { name: "First win" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Regular" })).toBeInTheDocument();

  fireEvent.click(getButton("Achieved"));
  expect(
    screen.getByRole("heading", { name: "First win" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Regular" }),
  ).not.toBeInTheDocument();
});

test("exists in German", async () => {
  const hub = startHubWithAchievements();
  if (hub.profile) hub.profile.language = "DE";
  openPage("/achievements");
  expect(await screen.findByText(/1\.234 Volt verdient/)).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Stammgast" }),
  ).toBeInTheDocument();
});

test("a lost connection can be tried again", async () => {
  const hub = startHubWithAchievements();
  const answer = hub.answers[achievementsCall];
  hub.answers[achievementsCall] = failToConnect;
  openPage("/achievements");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "cannot be reached",
  );
  if (answer) hub.answers[achievementsCall] = answer;
  fireEvent.click(getButton("Try again"));
  expect(await screen.findByText(/1,234 volts earned/)).toBeInTheDocument();
});
