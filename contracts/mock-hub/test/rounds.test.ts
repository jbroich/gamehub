import { expect, test } from "vitest";
import { playerIds, startHub } from "./hub.ts";

async function startedGame() {
  const started = await startHub();
  const [mia = "", jonas = ""] = await playerIds(started.call);
  const miaWins = [
    { playerId: mia, placement: 1, score: 12 },
    { playerId: jonas, placement: 2 },
  ];
  return {
    ...started,
    mia,
    jonas,
    miaWins,
    submitRound: (round: number | string, players: unknown = miaWins) =>
      started.call(`PUT /rounds/${round}`, { players }),
    submit: (body: unknown) => started.call("PUT /result", body),
  };
}

test("rounds are stored while the session goes on", async () => {
  const { submitRound, submit, jonas, call, state } = await startedGame();

  expect((await submitRound(1)).status).toBe(200);
  // Mia has left before the second round.
  expect(
    (await submitRound(2, [{ playerId: jonas, placement: 1 }])).status,
  ).toBe(200);

  expect(await state()).toMatchObject({
    status: "RUNNING",
    rounds: [
      { round: 1, players: [{ name: "Mia", score: 12 }, { name: "Jonas" }] },
      { round: 2, players: [{ name: "Jonas", placement: 1 }] },
    ],
    violations: [],
  });
  expect((await call("POST /heartbeat")).body).toEqual({ action: "CONTINUE" });

  expect((await submit({ outcome: "ROUNDS_COMPLETED" })).status).toBe(200);
  expect((await submit({ outcome: "ROUNDS_COMPLETED" })).status).toBe(200);
  expect(await state()).toMatchObject({ status: "COMPLETED", violations: [] });
  expect((await call("POST /heartbeat")).body).toEqual({ action: "SHUTDOWN" });
});

test("the same round again succeeds, another result does not", async () => {
  const { submitRound, miaWins, mia, state, control } = await startedGame();
  await submitRound(1);
  expect((await submitRound(1, miaWins.toReversed())).status).toBe(200);
  expect((await state()).violations).toEqual([]);

  const changed = await submitRound(1, [{ playerId: mia, placement: 1 }]);
  expect(changed.status).toBe(409);
  expect(changed.body).toMatchObject({ code: "RESULT_CONFLICT" });

  await control("cancel");
  expect((await submitRound(1)).status).toBe(200);
  expect((await submitRound(2)).body).toMatchObject({ code: "SESSION_ENDED" });
});

test("a round only has players of the session, each of them once", async () => {
  const { submitRound, mia, state } = await startedGame();
  const player = { playerId: mia, placement: 1 };
  for (const players of [
    [player, player],
    [{ ...player, playerId: "p_stranger" }],
  ]) {
    const answer = await submitRound(1, players);
    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({ code: "RESULT_INVALID" });
  }
  expect((await state()).rounds).toEqual([]);
  expect((await state()).violations).toHaveLength(2);
});

test.each([0, 1001, 1.5, "one"])("%s is not a round", async (round) => {
  const { submitRound } = await startedGame();
  const answer = await submitRound(round);
  expect(answer.status).toBe(400);
  expect(answer.body).toMatchObject({ code: "REQUEST_INVALID" });
});

test("without a round, there is nothing to complete", async () => {
  const { submit, state } = await startedGame();
  const answer = await submit({ outcome: "ROUNDS_COMPLETED" });
  expect(answer.status).toBe(422);
  expect(await state()).toMatchObject({
    status: "RUNNING",
    violations: [{ message: "No round was submitted before" }],
  });
});

test("a round has to survive an outage of the hub", async () => {
  const { submitRound, control, pass, state } = await startedGame();
  await control("outage", { mode: "UNAVAILABLE" });
  // The answer of an outage is not part of the contract.
  await expect(submitRound(1)).rejects.toThrow();
  await control("outage", { mode: "NONE" });

  pass(61);
  expect((await state()).violations).toMatchObject([
    { message: expect.stringMatching(/^Round 1 was not submitted again/) },
    { rule: "HEARTBEAT" },
  ]);
});

test("a round that is sent again after an outage is fine", async () => {
  const { submitRound, control, pass, state, call } = await startedGame();
  await control("outage", { mode: "UNAVAILABLE" });
  await expect(submitRound(1)).rejects.toThrow();
  await control("outage", { mode: "NONE" });
  pass(20);
  await call("POST /heartbeat");
  expect((await submitRound(1)).status).toBe(200);
  pass(25);
  await call("POST /heartbeat");
  pass(25);
  expect((await state()).violations).toEqual([]);
});

test("a check makes sure that a game sends its rounds again", async () => {
  const { call, state } = await startHub({ outageAtResult: true });
  const [mia = ""] = await playerIds(call);
  const round = { players: [{ playerId: mia, placement: 1 }] };

  // First without any answer, then with one that is not part of the contract.
  await expect(call("PUT /rounds/1", round)).rejects.toThrow();
  await expect(call("PUT /rounds/1", round)).rejects.toThrow();

  expect((await call("PUT /rounds/1", round)).status).toBe(200);
  const ending = await call("PUT /result", { outcome: "ROUNDS_COMPLETED" });
  expect(ending.status).toBe(200);
  expect((await state()).violations).toEqual([]);
});
