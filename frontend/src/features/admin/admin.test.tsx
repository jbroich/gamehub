import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import type {
  ActiveSession,
  GameDetails,
  ReviewedVersion,
} from "../../api/hub";
import { createGameDetails, createVersion } from "../../test/games";
import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";

const versionsCall = "GET /admin/versions?status=SUBMITTED";
const gamesCall = "GET /admin/games";
const sessionsCall = "GET /admin/sessions";

const reviewedVersion: ReviewedVersion = {
  slug: "quiz",
  developerName: "mia",
  version: createVersion({ minPlayers: 2, maxPlayers: 8 }),
};

const publishedGame = createGameDetails({
  activeVersion: "1.0.0",
  versions: [
    createVersion({ version: "1.1.0", status: "REJECTED" }),
    createVersion({ version: "1.0.0", status: "APPROVED" }),
  ],
});

function startHubWith({
  versions = [],
  games = [],
}: {
  versions?: ReviewedVersion[];
  games?: GameDetails[];
}) {
  const hub = startHub({ roles: ["PLAYER", "ADMIN"] });
  function show(newVersions: ReviewedVersion[], newGames: GameDetails[]) {
    hub.answers[versionsCall] = () => Response.json(newVersions);
    hub.answers[gamesCall] = () => Response.json(newGames);
  }
  show(versions, games);
  hub.answers[sessionsCall] = () => Response.json([]);
  return Object.assign(hub, { show });
}

describe("the page", () => {
  test("only admins see it", async () => {
    const hub = startHub({ roles: ["PLAYER", "DEVELOPER"] });
    openPage("/admin");
    expect(
      await screen.findByText("You are not allowed to see this page."),
    ).toBeInTheDocument();
    expect(hub.calls).not.toContain(gamesCall);
  });

  test("says that there is nothing to do", async () => {
    startHubWith({});
    openPage("/admin");
    expect(await screen.findByText(/nothing to do/)).toBeInTheDocument();
    expect(
      await screen.findByText("Nobody has created a game yet."),
    ).toBeInTheDocument();
  });

  test("a lost connection can be tried again", async () => {
    const hub = startHubWith({ games: [publishedGame] });
    hub.answers[versionsCall] = failToConnect;
    openPage("/admin");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    // The other list does not depend on it.
    expect(await screen.findByRole("table")).toBeInTheDocument();
    hub.show([reviewedVersion], [publishedGame]);
    fireEvent.click(getButton("Try again"));
    expect(await findButton("Approve: quiz 1.0.0")).toBeInTheDocument();
  });

  test("exists in German", async () => {
    const hub = startHubWith({
      versions: [reviewedVersion],
      games: [publishedGame],
    });
    if (hub.profile) hub.profile.language = "DE";
    openPage("/admin");
    expect(await findButton("Freigeben: quiz 1.0.0")).toBeInTheDocument();
    expect(screen.getByText("0,25 Kerne")).toBeInTheDocument();
    expect(await findButton("Sperren: quiz")).toBeInTheDocument();
  });
});

describe("versions waiting for approval", () => {
  test("show everything that matters", async () => {
    startHubWith({ versions: [reviewedVersion] });
    openPage("/admin");
    const card = await screen.findByRole("article");
    expect(
      within(card).getByRole("heading", { name: "Quiz Battle 1.0.0" }),
    ).toBeInTheDocument();
    for (const fact of [
      "Slugquiz",
      "Developermia",
      "SubmittedMar 5, 2026",
      "Players2–8",
      "CPU0.25 cores",
      "Memory256 MiB",
      "Maximum duration120 minutes",
      "Port8080",
      "Health endpoint/health",
      "Imageghcr.io/mia/quiz:1.0.0",
      `Digest${reviewedVersion.version.imageDigest}`,
    ]) {
      expect(card).toHaveTextContent(fact);
    }
    expect(card).not.toHaveTextContent("Private image");
  });

  test("point out a private image, because it could belong to somebody else", async () => {
    const { version } = reviewedVersion;
    startHubWith({
      versions: [
        { ...reviewedVersion, version: { ...version, hasPrivateImage: true } },
      ],
    });
    openPage("/admin");
    expect(await screen.findByRole("article")).toHaveTextContent(
      "Private imageOnly the GameHub may load it.",
    );
  });

  test("show the achievements, because players will read them", async () => {
    const { version } = reviewedVersion;
    const achievement = {
      id: "all-correct",
      name: "Know-it-all",
      description: "Answer every question correctly",
    };
    startHubWith({
      versions: [
        {
          ...reviewedVersion,
          version: { ...version, achievements: [achievement] },
        },
      ],
    });
    openPage("/admin");
    expect(await screen.findByRole("article")).toHaveTextContent(
      "Achievement 1Know-it-all (all-correct): Answer every question correctly",
    );
  });

  test("the developer may have deleted the account", async () => {
    const { slug, version } = reviewedVersion;
    startHubWith({
      versions: [{ slug, version: { ...version, maxPlayers: 2 } }],
    });
    openPage("/admin");
    const card = await screen.findByRole("article");
    expect(card).toHaveTextContent("the account was deleted");
    expect(card).toHaveTextContent("Players2CPU");
  });

  test("approving one changes both lists", async () => {
    const hub = startHubWith({
      versions: [reviewedVersion],
      games: [createGameDetails({ versions: [reviewedVersion.version] })],
    });
    hub.answers["POST /admin/versions/id-of-1.0.0/approve"] = () => {
      hub.show([], [publishedGame]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    const button = await findButton("Approve: quiz 1.0.0");
    fireEvent.click(button);
    fireEvent.click(button);

    const result = await screen.findByText("quiz 1.0.0 is approved.");
    expect(result).toHaveFocus();
    expect(result).toHaveAttribute("role", "status");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.getByText(/nothing to do/)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /^quiz/ })).toHaveTextContent(
      "1.0.0",
    );
    expect(hub.calls.filter((call) => call.startsWith("POST"))).toHaveLength(1);
  });

  test("rejecting one needs a reason", async () => {
    const hub = startHubWith({ versions: [reviewedVersion] });
    const rejectCall = "POST /admin/versions/id-of-1.0.0/reject";
    hub.answers[rejectCall] = () => createProblem(400, "REASON_INVALID");
    openPage("/admin");
    fireEvent.click(await findButton("Reject: quiz 1.0.0"));
    const reason = screen.getByLabelText("Reason for the rejection");
    expect(reason).toHaveFocus();
    expect(reason).toBeRequired();
    fireEvent.click(getButton("Reject"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please enter a reason",
    );
    expect(reason).toHaveAccessibleDescription(/Please enter a reason/);

    hub.answers[rejectCall] = () => {
      hub.show([], []);
      return createEmptyAnswer();
    };
    fireEvent.change(reason, { target: { value: "Does not start" } });
    expect(reason).toHaveAccessibleDescription(/486 characters left/);
    fireEvent.click(getButton("Reject"));
    expect(
      await screen.findByText("quiz 1.0.0 is rejected."),
    ).toBeInTheDocument();
    expect(hub.bodies[rejectCall]).toEqual({ reason: "Does not start" });
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  test("a rejection can be canceled", async () => {
    startHubWith({ versions: [reviewedVersion] });
    openPage("/admin");
    fireEvent.click(await findButton("Reject: quiz 1.0.0"));
    fireEvent.click(getButton("Cancel"));
    expect(getButton("Approve: quiz 1.0.0")).toBeEnabled();
  });

  test("a lost connection keeps the reason", async () => {
    const hub = startHubWith({ versions: [reviewedVersion] });
    hub.answers["POST /admin/versions/id-of-1.0.0/reject"] = failToConnect;
    openPage("/admin");
    fireEvent.click(await findButton("Reject: quiz 1.0.0"));
    const reason = screen.getByLabelText("Reason for the rejection");
    fireEvent.change(reason, { target: { value: "Does not start" } });
    fireEvent.click(getButton("Reject"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    expect(reason).toHaveValue("Does not start");
  });

  test("another admin was faster", async () => {
    const hub = startHubWith({ versions: [reviewedVersion] });
    hub.answers["POST /admin/versions/id-of-1.0.0/approve"] = () => {
      hub.show([], [publishedGame]);
      return createProblem(409, "VERSION_STATUS_CONFLICT");
    };
    openPage("/admin");
    fireEvent.click(await findButton("Approve: quiz 1.0.0"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "has changed in the meantime",
    );
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(getButton("Disable: quiz")).toBeInTheDocument();
  });
});

describe("all games", () => {
  const statusCall = "PUT /admin/games/quiz/status";

  test("show where they stand", async () => {
    const abandonedGame = createGameDetails({
      slug: "chess",
      status: "DISABLED",
    });
    delete abandonedGame.developerName;
    startHubWith({ games: [abandonedGame, publishedGame] });
    openPage("/admin");
    const table = await screen.findByRole("table");
    const [, chess, quiz] = within(table).getAllByRole("row");
    expect(chess).toHaveTextContent(
      "chessNone anymore, the account was deletedDisabledNoneEnable",
    );
    expect(quiz).toHaveTextContent("quizmiaNot disabled1.0.0Disable");
    expect(
      screen.getAllByRole("button", { name: /^Withdraw version/ }),
    ).toHaveLength(1);
  });

  test("disabling one needs a confirmation", async () => {
    const hub = startHubWith({ games: [publishedGame] });
    hub.answers[statusCall] = () => {
      hub.show([], [{ ...publishedGame, status: "DISABLED" }]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    fireEvent.click(await findButton("Disable: quiz"));
    expect(screen.getByText(/Running sessions end normally/)).toHaveFocus();
    fireEvent.click(getButton("Cancel"));
    expect(hub.calls).not.toContain(statusCall);

    fireEvent.click(getButton("Disable: quiz"));
    fireEvent.click(getButton("Disable"));
    expect(await screen.findByText("quiz is disabled.")).toBeInTheDocument();
    expect(hub.bodies[statusCall]).toEqual({ status: "DISABLED" });
    expect(getButton("Enable: quiz")).toBeInTheDocument();
    expect(
      screen.queryByText(/Running sessions end normally/),
    ).not.toBeInTheDocument();
  });

  test("enabling one works right away", async () => {
    const hub = startHubWith({
      games: [{ ...publishedGame, status: "DISABLED" }],
    });
    hub.answers[statusCall] = () => {
      hub.show([], [publishedGame]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    fireEvent.click(await findButton("Enable: quiz"));
    expect(await screen.findByText("quiz is enabled.")).toBeInTheDocument();
    expect(hub.bodies[statusCall]).toEqual({ status: "ACTIVE" });
  });

  test("withdrawing the active version needs a confirmation", async () => {
    const hub = startHubWith({ games: [publishedGame] });
    const withdrawCall = "POST /admin/versions/id-of-1.0.0/withdraw";
    hub.answers[withdrawCall] = () => {
      hub.show([], [createGameDetails()]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    fireEvent.click(await findButton("Withdraw version: quiz 1.0.0"));
    expect(screen.getByText(/leaves the catalog/)).toHaveFocus();
    expect(hub.calls).not.toContain(withdrawCall);
    fireEvent.click(getButton("Withdraw for good"));
    expect(
      await screen.findByText("quiz 1.0.0 is withdrawn."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Withdraw/ }),
    ).not.toBeInTheDocument();
  });

  test("a change that did not work can be tried again", async () => {
    const hub = startHubWith({ games: [publishedGame] });
    hub.answers[statusCall] = failToConnect;
    openPage("/admin");
    fireEvent.click(await findButton("Disable: quiz"));
    fireEvent.click(getButton("Disable"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    await waitFor(() => expect(getButton("Disable: quiz")).toBeEnabled());
  });
});

describe("running sessions", () => {
  const session: ActiveSession = {
    id: "session-1",
    gameSlug: "quiz",
    gameName: "Quiz Battle",
    status: "RUNNING",
    createdAt: "2026-03-05T12:00:00Z",
    deadlineAt: "2026-03-05T14:00:00Z",
    playerNames: ["Jonas", "Mia"],
  };
  const cancelCall = "POST /sessions/session-1/cancel";

  test("nobody is playing", async () => {
    startHubWith({});
    openPage("/admin");
    expect(
      await screen.findByText("Nobody is playing right now."),
    ).toBeInTheDocument();
  });

  test("cancelling one needs a confirmation", async () => {
    const hub = startHubWith({});
    hub.answers[sessionsCall] = () => Response.json([session]);
    hub.answers[cancelCall] = () => {
      hub.answers[sessionsCall] = () => Response.json([]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    fireEvent.click(await findButton("Cancel session Quiz Battle Jonas, Mia"));
    expect(screen.getByText(/ends for everyone/)).toHaveFocus();
    expect(hub.calls).not.toContain(cancelCall);

    fireEvent.click(getButton("End it for everyone"));
    expect(
      await screen.findByText("The session of Quiz Battle is cancelled."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Nobody is playing right now."),
    ).toBeInTheDocument();
  });

  test("a session that cannot be cancelled stays", async () => {
    const hub = startHubWith({});
    hub.answers[sessionsCall] = () => Response.json([session]);
    hub.answers[cancelCall] = failToConnect;
    openPage("/admin");
    fireEvent.click(await findButton("Cancel session Quiz Battle Jonas, Mia"));
    fireEvent.click(getButton("End it for everyone"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    expect(
      getButton("Cancel session Quiz Battle Jonas, Mia"),
    ).toBeInTheDocument();
  });
});

describe("automatic updates", () => {
  const updatesCall = "PUT /admin/games/quiz/automatic-updates";

  test("turning them on needs a confirmation", async () => {
    const hub = startHubWith({ games: [publishedGame] });
    hub.answers[updatesCall] = () => {
      hub.show([], [{ ...publishedGame, automaticUpdates: true }]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    fireEvent.click(await findButton("Use updates automatically: quiz"));
    expect(screen.getByText(/if you trust the developer/)).toHaveFocus();
    expect(hub.calls).not.toContain(updatesCall);

    fireEvent.click(getButton("Use updates automatically"));
    expect(
      await screen.findByText("quiz now uses updates automatically."),
    ).toBeInTheDocument();
    expect(hub.bodies[updatesCall]).toEqual({ enabled: true });
    expect(screen.getByText("Automatic updates")).toBeInTheDocument();
  });

  test("turning them off works right away", async () => {
    const hub = startHubWith({
      games: [{ ...publishedGame, automaticUpdates: true }],
    });
    hub.answers[updatesCall] = () => {
      hub.show([], [publishedGame]);
      return createEmptyAnswer();
    };
    openPage("/admin");
    fireEvent.click(await findButton("Approve each update again: quiz"));
    expect(
      await screen.findByText("Updates of quiz need an approval again."),
    ).toBeInTheDocument();
    expect(hub.bodies[updatesCall]).toEqual({ enabled: false });
    expect(screen.queryByText("Automatic updates")).not.toBeInTheDocument();
  });
});

test("an open question never turns into one about another version", async () => {
  const hub = startHubWith({
    versions: [reviewedVersion],
    games: [publishedGame],
  });
  openPage("/admin");
  fireEvent.click(await findButton("Withdraw version: quiz 1.0.0"));
  expect(getButton("Withdraw for good")).toBeInTheDocument();

  hub.answers[`POST /admin/versions/${reviewedVersion.version.id}/approve`] =
    () => {
      hub.show([], [{ ...publishedGame, activeVersion: "1.1.0" }]);
      return createEmptyAnswer();
    };
  fireEvent.click(screen.getByRole("button", { name: /^Approve: / }));

  await findButton("Withdraw version: quiz 1.1.0");
  expect(
    screen.queryByRole("button", { name: "Withdraw for good" }),
  ).not.toBeInTheDocument();
});
