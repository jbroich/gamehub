import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import type { Leaderboard } from "../../api/hub";
import {
  createEmptyAnswer,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

const monthCall = "GET /leaderboard?period=MONTH";
const allCall = "GET /leaderboard?period=ALL";

/** Whoever is not among the best three. */
const ben = {
  rank: 4,
  displayName: "Ben",
  look: {},
  points: 3,
  wins: 1,
  sessions: 8,
  you: false,
};

const leaderboard: Leaderboard = {
  games: [
    { slug: "chess", name: "Chess" },
    { slug: "quiz", name: "Quiz Battle" },
  ],
  entries: [
    {
      rank: 1,
      displayName: "Jonas",
      look: { title: "TITLE_LUCKY" },
      points: 1200,
      wins: 4,
      sessions: 9,
      you: false,
    },
    {
      rank: 2,
      displayName: "Mia",
      look: {},
      points: 7,
      wins: 2,
      sessions: 9,
      you: true,
    },
    {
      rank: 2,
      displayName: "Lea",
      look: {},
      points: 7,
      wins: 2,
      sessions: 9,
      you: false,
    },
    ben,
  ],
};

function startHubWithLeaderboard() {
  const hub = startHub();
  hub.answers[monthCall] = () => Response.json(leaderboard);
  hub.answers[allCall] = () => Response.json({ games: [], entries: [] });
  return hub;
}

const findPodium = async (name = "The best three") =>
  within(await screen.findByRole("list", { name }))
    .getAllByRole("listitem")
    .map((place) => place.textContent.replace(/\s+/g, " "));

describe("the leaderboard", () => {
  test("shows this month first", async () => {
    startHubWithLeaderboard();
    openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "Leaderboard" }));

    expect(await findPodium()).toEqual([
      "1. Jonas 1,200 Points 4 Wins · 9 Sessions",
      "2. Mia you 7 Points 2 Wins · 9 Sessions",
      "2. Lea 7 Points 2 Wins · 9 Sessions",
    ]);
    const [, benInTable] = within(screen.getByRole("table")).getAllByRole(
      "row",
    );
    expect(benInTable).toHaveTextContent("4Ben183");
    expect(getButton("This month")).toHaveAttribute("aria-pressed", "true");
  });

  test("can be limited to one game", async () => {
    const hub = startHubWithLeaderboard();
    hub.answers[`${monthCall}&gameSlug=quiz`] = () =>
      Response.json({ ...leaderboard, entries: [leaderboard.entries[1]] });
    openPage("/leaderboard");
    fireEvent.change(await screen.findByLabelText("Game"), {
      target: { value: "quiz" },
    });
    await waitFor(async () =>
      expect(await findPodium()).toEqual([
        "2. Mia you 7 Points 2 Wins · 9 Sessions",
      ]),
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Game")).toHaveValue("quiz");
  });

  test("says so if nobody has played", async () => {
    startHubWithLeaderboard();
    openPage("/leaderboard");
    fireEvent.click(await findButton("All time"));
    expect(
      await screen.findByText(/Nobody has finished a session/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Game")).not.toBeInTheDocument();
  });

  test("a lost connection can be tried again", async () => {
    const hub = startHubWithLeaderboard();
    hub.answers[monthCall] = failToConnect;
    openPage("/leaderboard");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    hub.answers[monthCall] = () => Response.json(leaderboard);
    fireEvent.click(getButton("Try again"));
    expect(await findPodium()).toHaveLength(3);
  });

  test("visitors have to log in", async () => {
    const hub = startHub({ isLoggedIn: false });
    openPage("/leaderboard");
    await screen.findByRole("heading", { name: "Leaderboard" });
    expect(hub.calls).not.toContain(monthCall);
    expect(
      screen.queryByRole("link", { name: "Leaderboard" }),
    ).not.toBeInTheDocument();
  });

  test("exists in German", async () => {
    const hub = startHubWithLeaderboard();
    if (hub.profile) hub.profile.language = "DE";
    openPage("/leaderboard");
    expect(await findPodium("Die besten drei")).toContain(
      "1. Jonas 1.200 Punkte 4 Siege · 9 Runden",
    );
  });
});

describe("hiding in the profile", () => {
  test("works and can be taken back", async () => {
    const hub = startHub();
    let hidden = false;
    hub.answers["GET /leaderboard/me"] = () => Response.json({ hidden });
    hub.answers["PUT /leaderboard/me"] = (body) => {
      hidden = (body as { hidden: boolean }).hidden;
      return createEmptyAnswer();
    };
    openPage("/profile");
    const checkbox = await screen.findByLabelText(/^Show me/);
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);
    await waitFor(() =>
      expect(screen.getByLabelText(/^Show me/)).not.toBeChecked(),
    );
    expect(hub.bodies["PUT /leaderboard/me"]).toEqual({ hidden: true });

    await waitFor(() =>
      expect(screen.getByLabelText(/^Show me/)).toBeEnabled(),
    );
    fireEvent.click(screen.getByLabelText(/^Show me/));
    await waitFor(() => expect(hidden).toBe(false));
  });

  test("a change that did not arrive is not shown", async () => {
    const hub = startHub();
    hub.answers["PUT /leaderboard/me"] = failToConnect;
    openPage("/profile");
    fireEvent.click(await screen.findByLabelText(/^Show me/));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    expect(screen.getByLabelText(/^Show me/)).toBeChecked();
  });
});
