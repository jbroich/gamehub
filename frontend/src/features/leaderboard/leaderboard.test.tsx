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
  ],
};

function startHubWithLeaderboard() {
  const hub = startHub();
  hub.answers[monthCall] = () => Response.json(leaderboard);
  hub.answers[allCall] = () => Response.json({ games: [], entries: [] });
  return hub;
}

const findRows = async () =>
  within(await screen.findByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent);

describe("the leaderboard", () => {
  test("shows this month first", async () => {
    startHubWithLeaderboard();
    openPage("/");
    fireEvent.click(await screen.findByRole("link", { name: "Leaderboard" }));

    expect(await findRows()).toEqual([
      "1.JonasLucky one1,20049",
      "2.Mia (you)729",
      "2.Lea729",
    ]);
    const badges = document.querySelectorAll(".top-three .badge");
    expect(
      [...badges].map((badge) => badge.textContent?.split(".")[0]),
    ).toEqual(["1", "2", "2"]);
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
      expect(await findRows()).toEqual(["2.Mia (you)729"]),
    );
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
    expect(await findRows()).toHaveLength(3);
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
    expect(await findRows()).toContain("1.JonasGlückspilz1.20049");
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
