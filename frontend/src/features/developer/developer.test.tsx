import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import type { GameDetails, VersionDetails } from "../../api/hub";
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

const gamePath = "/developer/games/quiz";

function startHubWith(...games: GameDetails[]) {
  const hub = startHub({ roles: ["PLAYER", "DEVELOPER"] });
  hub.answers["GET /developer/games"] = () => Response.json(games);
  return hub;
}

/** The game has the given versions, the one submitted last first. */
function startHubWithVersions(
  activeVersion: string,
  ...versions: VersionDetails[]
) {
  const game = createGameDetails({ activeVersion, versions });
  return { hub: startHubWith(game), game };
}

const enter = (label: string, text: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } });

const chooseFile = (label: string, file: File) =>
  fireEvent.change(screen.getByLabelText(label), { target: { files: [file] } });

describe("own games", () => {
  test("only developers see them", async () => {
    const hub = startHub();
    openPage("/developer");
    expect(
      await screen.findByText("You are not allowed to see this page."),
    ).toBeInTheDocument();
    expect(hub.calls).not.toContain("GET /developer/games");
  });

  test("without a game, the page explains how to start", async () => {
    startHubWith();
    openPage("/developer");
    expect(
      await screen.findByText("You have not created a game yet."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Then submit a version/)).toBeInTheDocument();
  });

  test("a lost connection can be tried again", async () => {
    const hub = startHubWith();
    hub.answers["GET /developer/games"] = failToConnect;
    openPage("/developer");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    hub.answers["GET /developer/games"] = () =>
      Response.json([createGameDetails()]);
    fireEvent.click(getButton("Try again"));
    expect(
      await screen.findByRole("heading", { name: "quiz" }),
    ).toBeInTheDocument();
  });

  test.each([
    {
      state: "a new game only has its slug",
      game: createGameDetails(),
      texts: ["quiz", "Nothing published"],
    },
    {
      state: "the name comes from the active version",
      game: createGameDetails({
        activeVersion: "1.0.0",
        versions: [
          createVersion({ version: "1.1.0", name: "New name" }),
          createVersion({ status: "APPROVED" }),
        ],
      }),
      texts: [
        "Quiz Battle",
        "Active version 1.0.0",
        "Version 1.1.0 is waiting for approval",
      ],
    },
    {
      state: "without an active version, the one submitted last has the name",
      game: createGameDetails({
        versions: [
          createVersion({ version: "1.1.0", name: "New", status: "REJECTED" }),
          createVersion({ status: "RETIRED" }),
        ],
      }),
      texts: ["New", "Nothing published", "Version 1.1.0 was rejected"],
    },
    {
      state: "a disabled game says so",
      game: createGameDetails({
        status: "DISABLED",
        activeVersion: "1.0.0",
        versions: [createVersion({ status: "APPROVED" })],
      }),
      texts: ["Quiz Battle", "Disabled by an admin"],
    },
  ])("$state", async ({ game, texts }) => {
    startHubWith(game);
    openPage("/developer");
    const tile = await screen.findByRole("link", { name: /quiz/ });
    expect(within(tile).getByRole("heading")).toHaveTextContent(
      texts[0] as string,
    );
    for (const text of texts) expect(tile).toHaveTextContent(text);
    expect(tile).toHaveAttribute("href", gamePath);
  });

  test("the page exists in German", async () => {
    const hub = startHubWith();
    if (hub.profile) hub.profile.language = "DE";
    openPage("/developer");
    expect(
      await screen.findByText("Du hast noch kein Spiel angelegt."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Kennung")).toHaveAccessibleDescription(
      /nie mehr ändern/,
    );
  });
});

describe("creating a game", () => {
  test("leads to the page of the game", async () => {
    const hub = startHubWith();
    hub.answers["POST /developer/games"] = () => {
      hub.answers["GET /developer/games"] = () =>
        Response.json([createGameDetails()]);
      return new Response(null, { status: 201 });
    };
    openPage("/developer");
    expect(await screen.findByLabelText("Slug")).toHaveAccessibleDescription(
      /never change it/,
    );
    expect(screen.getByText(/Your display name “mia”/)).toBeInTheDocument();
    enter("Slug", "quiz");
    enter("Description", "Who knows more?");
    fireEvent.click(getButton("Create game"));

    expect(
      await screen.findByRole("heading", { level: 1, name: "quiz" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe(gamePath);
    expect(hub.bodies["POST /developer/games"]).toEqual({
      slug: "quiz",
      description: "Who knows more?",
    });
  });

  test.each([
    { code: "SLUG_TAKEN", label: "Slug", text: /already has this slug/ },
    { code: "SLUG_INVALID", label: "Slug", text: /3 to 40 lowercase/ },
    {
      code: "DESCRIPTION_INVALID",
      label: "Description",
      text: /at most 500 characters/,
    },
  ])("$code is explained at its field", async ({ code, label, text }) => {
    const hub = startHubWith();
    hub.answers["POST /developer/games"] = () => createProblem(400, code);
    openPage("/developer");
    await findButton("Create game");
    enter("Slug", "quiz");
    fireEvent.click(getButton("Create game"));
    await waitFor(() =>
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(text),
    );
    expect(screen.getByLabelText(label)).toBeInvalid();
    expect(screen.getByLabelText("Slug")).toHaveValue("quiz");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  test("a lost connection keeps what was entered", async () => {
    const hub = startHubWith();
    hub.answers["POST /developer/games"] = failToConnect;
    openPage("/developer");
    await findButton("Create game");
    enter("Slug", "quiz");
    fireEvent.click(getButton("Create game"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    expect(screen.getByLabelText("Slug")).toHaveValue("quiz");
    expect(screen.getByLabelText("Slug")).toBeValid();
  });

  test("a double click creates it once", async () => {
    const hub = startHubWith();
    hub.answers["POST /developer/games"] = () => new Promise(() => undefined);
    openPage("/developer");
    const button = await findButton("Create game");
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(
      hub.calls.filter((call) => call === "POST /developer/games"),
    ).toHaveLength(1);
  });
});

describe("the page of a game", () => {
  test("only developers see it", async () => {
    const hub = startHub();
    openPage(gamePath);
    expect(
      await screen.findByText("You are not allowed to see this page."),
    ).toBeInTheDocument();
    expect(hub.calls).not.toContain("GET /developer/games");
  });

  test("the game of someone else does not exist here", async () => {
    startHubWith(createGameDetails({ slug: "other" }));
    openPage(gamePath);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This game does not exist.",
    );
  });

  test("a lost connection can be tried again", async () => {
    const hub = startHubWith();
    hub.answers["GET /developer/games"] = failToConnect;
    openPage(gamePath);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot be reached",
    );
    hub.answers["GET /developer/games"] = () =>
      Response.json([createGameDetails()]);
    fireEvent.click(getButton("Try again"));
    expect(
      await screen.findByText("You have not submitted a version yet."),
    ).toBeInTheDocument();
  });

  test("automatic updates explain what they do and what is wrong", async () => {
    startHubWith(
      createGameDetails({
        automaticUpdates: true,
        updateProblem: "PLATFORM_MISSING",
      }),
    );
    openPage(gamePath);
    expect(
      await screen.findByText(/the next session uses it/),
    ).toBeInTheDocument();
    expect(screen.getByText(/does not run everywhere/)).toBeInTheDocument();
  });

  test("a disabled game explains what that means", async () => {
    startHubWith(createGameDetails({ status: "DISABLED" }));
    openPage(gamePath);
    expect(await screen.findByText(/nobody can start it/)).toBeInTheDocument();
  });

  test("the page exists in German", async () => {
    const { hub } = startHubWithVersions("", createVersion());
    if (hub.profile) hub.profile.language = "DE";
    openPage(gamePath);
    expect(await findButton("Einreichen")).toBeInTheDocument();
    expect(screen.getByText("Wartet auf Freigabe")).toBeInTheDocument();
    // The day comes first, other than in English.
    expect(screen.getByText(/05\.03\.2026/)).toBeInTheDocument();
  });
});

describe("changing the description", () => {
  test("it is saved", async () => {
    const hub = startHubWith(createGameDetails());
    hub.answers["PATCH /developer/games/quiz"] = createEmptyAnswer;
    openPage(gamePath);
    expect(await screen.findByLabelText("Description")).toHaveValue(
      "Who knows more?",
    );
    enter("Description", "Find out!");
    fireEvent.click(getButton("Save"));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(hub.bodies["PATCH /developer/games/quiz"]).toEqual({
      description: "Find out!",
    });
  });

  test("shows how much still fits", async () => {
    startHubWith(createGameDetails());
    openPage(gamePath);
    const description = await screen.findByLabelText("Description");
    enter("Description", "🎲".repeat(499));
    expect(description).toHaveAccessibleDescription("1 character left");
    expect(description).toBeValid();
    enter("Description", "a".repeat(502));
    expect(description).toHaveAccessibleDescription("2 characters too many");
    expect(description).toBeInvalid();
  });

  test("a description that is not possible is explained", async () => {
    const hub = startHubWith(createGameDetails());
    hub.answers["PATCH /developer/games/quiz"] = () =>
      createProblem(400, "DESCRIPTION_INVALID");
    openPage(gamePath);
    await findButton("Save");
    enter("Description", "a".repeat(501));
    fireEvent.click(getButton("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "at most 500 characters",
    );
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
});

describe("changing the preview image", () => {
  const image = new File(["image"], "image.png", { type: "image/png" });
  const imageCall = "PUT /developer/games/quiz/image";
  const getImageAddress = () =>
    document.querySelector<HTMLImageElement>("main img")?.src;

  test("it is uploaded and shown", async () => {
    const hub = startHubWith(createGameDetails());
    hub.answers[imageCall] = () => {
      hub.answers["GET /developer/games"] = () =>
        Response.json([createGameDetails({ hasImage: true })]);
      return createEmptyAnswer();
    };
    openPage(gamePath);
    await screen.findByLabelText("Choose image");
    expect(getImageAddress()).toBeUndefined();

    chooseFile("Choose image", image);
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(hub.bodies[imageCall]).toBe(image);
    const firstAddress = getImageAddress();
    expect(firstAddress).toContain("/api/v1/games/quiz/image");

    chooseFile("Choose image", image);
    // Another address, or the browser would keep showing the old image.
    await waitFor(() => expect(getImageAddress()).not.toBe(firstAddress));
  });

  test("a file that is too large is not even uploaded", async () => {
    const hub = startHubWith(createGameDetails());
    openPage(gamePath);
    const input = await screen.findByLabelText("Choose image");
    const largeImage = new File([new Uint8Array(1024 * 1024 + 1)], "a.png");
    chooseFile("Choose image", largeImage);
    expect(await screen.findByRole("alert")).toHaveTextContent("at most 1 MB");
    expect(input).toHaveAccessibleDescription(/file with at most 1 MB/);
    expect(hub.calls).not.toContain(imageCall);
  });

  test("another format is explained without uploading it", async () => {
    const hub = startHubWith(createGameDetails());
    openPage("/developer/games/quiz");
    await screen.findByLabelText("Choose image");
    chooseFile(
      "Choose image",
      new File(["GIF89a"], "cover.gif", { type: "image/gif" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "PNG, JPEG or WebP",
    );
    expect(hub.calls).not.toContain(imageCall);
  });

  test("a file that is no image is explained", async () => {
    const hub = startHubWith(createGameDetails());
    hub.answers[imageCall] = () => createProblem(400, "IMAGE_INVALID");
    openPage(gamePath);
    await screen.findByLabelText("Choose image");
    chooseFile("Choose image", image);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "PNG, JPEG or WebP",
    );
  });
});

describe("submitting a version", () => {
  const submitCall = "POST /developer/games/quiz/versions";
  const manifest = { id: "quiz", version: "1.0.0" };

  test("the new version appears and the form is empty again", async () => {
    const hub = startHubWith(createGameDetails());
    let finishSubmission: () => void = () => undefined;
    hub.answers[submitCall] = () =>
      new Promise((resolve) => {
        finishSubmission = () => {
          hub.answers["GET /developer/games"] = () =>
            Response.json([createGameDetails({ versions: [createVersion()] })]);
          resolve(Response.json(createVersion(), { status: 201 }));
        };
      });
    openPage(gamePath);
    await findButton("Submit");
    enter("Manifest (JSON)", JSON.stringify(manifest));
    fireEvent.click(getButton("Submit"));

    expect(await screen.findByText(/is checking/)).toBeInTheDocument();
    expect(getButton("Submit")).toBeDisabled();
    finishSubmission();

    expect(await screen.findByText(/^Submitted\. Now/)).toBeInTheDocument();
    expect(hub.bodies[submitCall]).toEqual(manifest);
    expect(screen.getByLabelText("Manifest (JSON)")).toHaveValue("");
    const row = screen.getByRole("row", { name: /1\.0\.0/ });
    expect(row).toHaveTextContent("Waiting for approval");
  });

  test("with automatic updates, it applies right away", async () => {
    const hub = startHubWith(createGameDetails({ automaticUpdates: true }));
    hub.answers[submitCall] = () =>
      Response.json(createVersion({ status: "APPROVED" }), { status: 201 });
    openPage(gamePath);
    await findButton("Submit");
    enter("Manifest (JSON)", JSON.stringify(manifest));
    fireEvent.click(getButton("Submit"));
    expect(
      await screen.findByText(/The next session uses this version/),
    ).toBeInTheDocument();
  });

  test("another private image needs an approval in spite of automatic updates", async () => {
    const hub = startHubWith(createGameDetails({ automaticUpdates: true }));
    hub.answers[submitCall] = () =>
      Response.json(createVersion({ hasPrivateImage: true }), { status: 201 });
    openPage(gamePath);
    await findButton("Submit");
    enter("Manifest (JSON)", JSON.stringify(manifest));
    fireEvent.click(getButton("Submit"));
    expect(await screen.findByText(/^Submitted\. Now/)).toBeInTheDocument();
  });

  test("a file fills the form", async () => {
    startHubWith(createGameDetails());
    openPage(gamePath);
    await findButton("Submit");
    chooseFile("Choose file", new File(['{"id": "quiz"}'], "manifest.json"));
    await waitFor(() =>
      expect(screen.getByLabelText("Manifest (JSON)")).toHaveValue(
        '{"id": "quiz"}',
      ),
    );
  });

  test("text that is not JSON is explained without asking the hub", async () => {
    const hub = startHubWith(createGameDetails());
    openPage(gamePath);
    await findButton("Submit");
    enter("Manifest (JSON)", "{ id: quiz }");
    fireEvent.click(getButton("Submit"));
    expect(screen.getByRole("alert")).toHaveTextContent("not valid JSON");
    const input = screen.getByLabelText("Manifest (JSON)");
    expect(input).toHaveAccessibleDescription(/not valid JSON/);
    expect(input).toHaveValue("{ id: quiz }");
    expect(hub.calls).not.toContain(submitCall);

    enter("Manifest (JSON)", "{}");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("everything that is wrong with the manifest is listed", async () => {
    const hub = startHubWith(createGameDetails());
    hub.answers[submitCall] = () =>
      createProblem(400, "MANIFEST_INVALID", [
        { field: "port", message: "must be at least 1024" },
        {
          field: "image",
          message: "does not exist, or the hub may not read it",
        },
      ]);
    openPage(gamePath);
    await findButton("Submit");
    enter("Manifest (JSON)", "{}");
    fireEvent.click(getButton("Submit"));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("port: must be at least 1024");
    expect(alert).toHaveTextContent("image: does not exist");
    expect(screen.getByLabelText("Manifest (JSON)")).toHaveValue("{}");
  });
});

describe("versions", () => {
  const withdrawCall = (version: string) =>
    `POST /developer/games/quiz/versions/${version}/withdraw`;

  test("show which images are private", async () => {
    startHubWithVersions(
      "1.1.0",
      createVersion({ version: "1.2.0", hasPrivateImage: true }),
      createVersion({ version: "1.1.0", status: "APPROVED" }),
    );
    openPage(gamePath);
    const privateRow = await screen.findByRole("row", { name: /^1\.2\.0/ });
    expect(within(privateRow).getByText("Private")).toBeInTheDocument();
    const publicRow = screen.getByRole("row", { name: /^1\.1\.0/ });
    expect(within(publicRow).queryByText("Private")).not.toBeInTheDocument();
  });

  test("show what became of them", async () => {
    startHubWithVersions(
      "1.1.0",
      createVersion({ version: "1.3.0" }),
      createVersion({
        version: "1.2.0",
        status: "REJECTED",
        reviewNote: "Does not start",
      }),
      createVersion({ version: "1.1.0", status: "APPROVED" }),
      createVersion({ version: "1.0.0", status: "APPROVED" }),
      createVersion({ version: "0.9.0", status: "RETIRED" }),
    );
    openPage(gamePath);
    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    [
      ["1.3.0", "Waiting for approval"],
      ["1.2.0", "RejectedReason: Does not start"],
      ["1.1.0", "Active"],
      ["1.0.0", "Approved"],
      ["0.9.0", "Withdrawn"],
    ].forEach(([version, status], index) => {
      expect(rows[index]).toHaveTextContent(`${version}${status}`);
    });
    expect(rows[0]).toHaveTextContent("Mar 5, 2026");
    expect(rows[0]).toHaveTextContent("ghcr.io/mia/quiz:1.3.0");
    expect(within(rows[0] as HTMLElement).getByTitle(/^sha256:.{64}$/))
      // Only as much as is needed to recognize it.
      .toHaveTextContent("sha256:0123456789ab…");
    expect(
      screen
        .getAllByRole("button", { name: /^Withdraw/ })
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Withdraw: 1.1.0", "Withdraw: 1.0.0"]);
  });

  test("withdrawing needs a confirmation", async () => {
    const version = createVersion({ status: "APPROVED" });
    const { hub, game } = startHubWithVersions("1.0.0", version);
    hub.answers[withdrawCall("1.0.0")] = () => {
      hub.answers["GET /developer/games"] = () =>
        Response.json([
          {
            ...game,
            activeVersion: "",
            versions: [{ ...version, status: "RETIRED" }],
          },
        ]);
      return createEmptyAnswer();
    };
    openPage(gamePath);
    fireEvent.click(await findButton("Withdraw: 1.0.0"));
    fireEvent.click(getButton("Cancel"));
    expect(hub.calls).not.toContain(withdrawCall("1.0.0"));

    fireEvent.click(getButton("Withdraw: 1.0.0"));
    fireEvent.click(getButton("Withdraw for good"));
    const result = await screen.findByText("Version 1.0.0 is withdrawn.");
    // The button is gone, so the keyboard continues here.
    expect(result).toHaveFocus();
    expect(screen.getByText("Withdrawn")).toBeInTheDocument();
    expect(screen.getByText("Nothing published")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Withdraw/ }),
    ).not.toBeInTheDocument();
  });

  test.each([
    { withdrawn: "1.1.0", others: ["1.0.0"], text: /approved before/ },
    { withdrawn: "1.1.0", others: [], text: /leaves the catalog/ },
    { withdrawn: "1.0.0", others: ["1.0.0"], text: /stays as it is/ },
  ])(
    "without $withdrawn next to $others: $text",
    async ({ withdrawn, others, text }) => {
      startHubWithVersions(
        "1.1.0",
        ...["1.1.0", ...others].map((version) =>
          createVersion({ version, status: "APPROVED" }),
        ),
      );
      openPage(gamePath);
      fireEvent.click(await findButton(`Withdraw: ${withdrawn}`));
      expect(screen.getByText(text)).toBeInTheDocument();
    },
  );

  test("a version someone else has withdrawn is shown like that", async () => {
    const version = createVersion({ status: "APPROVED" });
    const { hub, game } = startHubWithVersions("1.0.0", version);
    hub.answers[withdrawCall("1.0.0")] = () => {
      hub.answers["GET /developer/games"] = () =>
        Response.json([
          { ...game, versions: [{ ...version, status: "RETIRED" }] },
        ]);
      return createProblem(409, "VERSION_STATUS_CONFLICT");
    };
    openPage(gamePath);
    fireEvent.click(await findButton("Withdraw: 1.0.0"));
    fireEvent.click(getButton("Withdraw for good"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "has changed in the meantime",
    );
    expect(
      screen.queryByRole("button", { name: /Withdraw/ }),
    ).not.toBeInTheDocument();
  });
});

test("a reload that fails keeps the page and what was typed", async () => {
  const hub = startHubWith(createGameDetails());
  openPage("/developer/games/quiz");
  fireEvent.change(await screen.findByLabelText("Description"), {
    target: { value: "Not saved yet" },
  });
  hub.answers["POST /developer/games/quiz/versions"] = () => {
    hub.answers["GET /developer/games"] = failToConnect;
    return Response.json(createVersion(), { status: 201 });
  };
  fireEvent.change(screen.getByLabelText("Manifest (JSON)"), {
    target: { value: "{}" },
  });
  fireEvent.click(getButton("Submit"));

  expect(await screen.findByText(/^Submitted/)).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("cannot be reached");
  expect(screen.getByLabelText("Description")).toHaveValue("Not saved yet");
});
