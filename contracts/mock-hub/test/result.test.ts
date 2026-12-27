import { describe, expect, test } from "vitest";
import { readJson } from "../../validation/files.ts";
import { parseManifest } from "../src/manifest.ts";
import { playerIds, startHub } from "./hub.ts";

async function startedGame(options?: Parameters<typeof startHub>[0]) {
  const started = await startHub(options);
  const [mia = "", jonas = ""] = await playerIds(started.call);
  return {
    ...started,
    submit: (body: unknown) => started.call("PUT /result", body),
    miaWins: {
      outcome: "COMPLETED",
      players: [
        { playerId: mia, placement: 1, score: 1200 },
        { playerId: jonas, placement: 2 },
      ],
    },
    mia,
    jonas,
  };
}

test("a completed result ends the session", async () => {
  const { submit, miaWins, call, state, redeem, openLink } =
    await startedGame();
  expect((await submit(miaWins)).status).toBe(200);
  expect(await state()).toMatchObject({
    status: "COMPLETED",
    result: {
      outcome: "COMPLETED",
      players: [
        { name: "Mia", placement: 1, score: 1200, finished: true },
        { name: "Jonas", placement: 2, finished: true },
      ],
    },
    violations: [],
  });
  expect((await call("POST /heartbeat")).body).toEqual({ action: "SHUTDOWN" });
  expect((await redeem(await openLink(1))).body).toMatchObject({
    code: "SESSION_ENDED",
  });
});

test("an aborted result ends the session with its reason", async () => {
  const { submit, state } = await startedGame();
  const body = { outcome: "ABORTED", reason: "Not enough players joined" };
  expect((await submit(body)).status).toBe(200);
  expect(await state()).toMatchObject({ status: "ABORTED", result: body });
});

test("the same result again succeeds, whatever the order of the players", async () => {
  const { submit, miaWins, mia, jonas, state } = await startedGame();
  await submit(miaWins);
  const again = {
    outcome: "COMPLETED",
    players: [
      { playerId: jonas, placement: 2, finished: true },
      { playerId: mia, placement: 1, score: 1200 },
    ],
  };
  expect((await submit(again)).status).toBe(200);
  expect((await state()).violations).toEqual([]);
});

test("a different result afterwards is a conflict", async () => {
  const { submit, miaWins, state } = await startedGame();
  await submit(miaWins);
  const answer = await submit({ outcome: "ABORTED", reason: "Crash" });
  expect(answer.status).toBe(409);
  expect(answer.body).toMatchObject({ code: "RESULT_CONFLICT" });
  expect(await state()).toMatchObject({
    status: "COMPLETED",
    violations: [{ rule: "RESULT" }],
  });
});

test("a result after the host cancelled is refused, but nobody's fault", async () => {
  const { submit, miaWins, control, state } = await startedGame();
  await control("cancel");
  expect((await submit(miaWins)).body).toMatchObject({ code: "SESSION_ENDED" });
  expect((await state()).violations).toEqual([]);
});

describe("players in the result", () => {
  test.each([
    ["one is missing", (mia: string) => [mia], "Jonas is missing"],
    [
      "one appears twice",
      (mia: string, jonas: string) => [mia, jonas, mia],
      "Mia appears more than once",
    ],
    [
      "one does not take part",
      (mia: string, jonas: string) => [mia, jonas, "p_stranger"],
      "p_stranger does not take part",
    ],
  ])("are refused if %s", async (_, pick, detail) => {
    const { submit, mia, jonas, state } = await startedGame();
    const players = pick(mia, jonas).map((playerId) => ({
      playerId,
      placement: 1,
    }));
    const answer = await submit({ outcome: "COMPLETED", players });
    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({ code: "RESULT_INVALID" });
    expect(answer.body?.["detail"]).toContain(detail);
    expect(await state()).toMatchObject({
      status: "RUNNING",
      violations: [{ rule: "RESULT" }],
    });
  });
});

test("a result that breaks the schema names only the actual problem", async () => {
  const { submit, mia, state } = await startedGame();
  const answer = await submit({
    outcome: "COMPLETED",
    players: [{ playerId: mia, placement: 0 }],
  });
  expect(answer.status).toBe(400);
  expect(answer.body).toMatchObject({
    code: "REQUEST_INVALID",
    detail: "players[0].placement: must be >= 1",
  });
  expect((await state()).violations).toMatchObject([{ rule: "RESULT" }]);
});

test("a wrong aborted result names only the actual problem", async () => {
  const { submit } = await startedGame();
  const answer = await submit({ outcome: "ABORTED", reason: "" });
  expect(answer.body?.["detail"]).toMatch(/^reason: must match pattern/);
});

describe("achievements", () => {
  const allCorrect = {
    id: "all-correct",
    name: "Know-it-all",
    description: "Answer every question correctly",
  };

  const createManifest = (achievements: unknown[]) =>
    parseManifest({
      ...readJson("game-manifest/examples/quiz-battle.json"),
      achievements,
    });

  function createResult(mia: string, jonas: string, achievements: string[]) {
    return {
      outcome: "COMPLETED",
      players: [
        { playerId: mia, placement: 1, achievements },
        { playerId: jonas, placement: 2 },
      ],
    };
  }

  test("belong to the result", async () => {
    const manifest = createManifest([allCorrect]);
    const { submit, mia, jonas, state } = await startedGame({ manifest });
    const answer = await submit(createResult(mia, jonas, ["all-correct"]));
    expect(answer.status).toBe(200);
    expect(await state()).toMatchObject({
      status: "COMPLETED",
      result: { players: [{ name: "Mia", achievements: ["all-correct"] }, {}] },
      violations: [],
    });
  });

  test("that are not in the manifest cost nobody the result", async () => {
    const manifest = createManifest([allCorrect]);
    const { submit, mia, jonas, state } = await startedGame({ manifest });
    const answer = await submit(createResult(mia, jonas, ["all-corect"]));
    expect(answer.status).toBe(200);
    expect(await state()).toMatchObject({
      status: "COMPLETED",
      violations: [
        {
          rule: "RESULT",
          message: "Achievement all-corect is not in the manifest",
        },
      ],
    });
  });

  test("an empty list is the same as none", async () => {
    const { submit, mia, jonas, state } = await startedGame();
    await submit(createResult(mia, jonas, []));
    const again = {
      outcome: "COMPLETED",
      players: [
        { playerId: mia, placement: 1 },
        { playerId: jonas, placement: 2 },
      ],
    };
    expect((await submit(again)).status).toBe(200);
    expect((await state()).violations).toEqual([]);
  });

  test("need different IDs", () => {
    expect(() => createManifest([allCorrect, allCorrect])).toThrow(
      "two of them have the same id",
    );
  });
});
