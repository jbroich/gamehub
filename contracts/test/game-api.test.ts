import { describe, expect, test } from "vitest";
import {
  operations,
  requestErrors,
  responseErrors,
} from "../validation/game-api.ts";

const mia = { playerId: "p_8Kx2", placement: 1, score: 1200 };
const jonas = { playerId: "p_Qz71", placement: 2, score: 950 };

function resultErrors(body: unknown) {
  return requestErrors("PUT /result", body);
}

test("the Game API consists of exactly five calls", () => {
  expect(operations.toSorted()).toEqual([
    "GET /session",
    "POST /heartbeat",
    "POST /tickets/redeem",
    "PUT /result",
    "PUT /rounds/{round}",
  ]);
});

describe("completed result", () => {
  test.each([
    ["placement and score", [mia, jonas]],
    ["no score", [{ playerId: "p_8Kx2", placement: 1 }]],
    ["negative score", [{ ...mia, score: -3 }]],
    ["a tie, for example in a team", [mia, { ...jonas, placement: 1 }]],
    ["a player who left", [mia, { ...jonas, finished: false }]],
    ["achievements", [{ ...mia, achievements: ["all-correct"] }, jonas]],
    ["no achievements", [{ ...mia, achievements: [] }, jonas]],
  ])("accepts %s", (_, players) => {
    expect(resultErrors({ outcome: "COMPLETED", players })).toEqual([]);
  });

  test.each([
    ["no players", []],
    ["missing placement", [{ playerId: "p_8Kx2", score: 1200 }]],
    ["placement below 1", [{ ...mia, placement: 0 }]],
    ["score with decimals", [{ ...mia, score: 12.5 }]],
    ["finished as text", [{ ...mia, finished: "no" }]],
    ["misspelled field", [{ ...mia, finishd: false }]],
    ["an achievement twice", [{ ...mia, achievements: ["a", "a"] }]],
    ["an achievement with a name", [{ ...mia, achievements: ["All correct"] }]],
  ])("rejects %s", (_, players) => {
    expect(resultErrors({ outcome: "COMPLETED", players })).not.toEqual([]);
  });

  test("rejects a reason", () => {
    const body = { outcome: "COMPLETED", players: [mia], reason: "Done" };
    expect(resultErrors(body)).not.toEqual([]);
  });
});

describe("rounds", () => {
  const roundErrors = (body: unknown) =>
    requestErrors("PUT /rounds/{round}", body);

  test("consist of the players who played them", () => {
    expect(roundErrors({ players: [mia, jonas] })).toEqual([]);
    expect(roundErrors({ players: [mia] })).toEqual([]);
    expect(roundErrors({ players: [] })).not.toEqual([]);
    expect(roundErrors({ outcome: "COMPLETED", players: [mia] })).not.toEqual(
      [],
    );
  });

  test("are completed without repeating them", () => {
    expect(resultErrors({ outcome: "ROUNDS_COMPLETED" })).toEqual([]);
    expect(
      resultErrors({ outcome: "ROUNDS_COMPLETED", players: [mia] }),
    ).not.toEqual([]);
  });
});

describe("aborted result", () => {
  test("accepts a short reason", () => {
    const body = { outcome: "ABORTED", reason: "Not enough players joined" };
    expect(resultErrors(body)).toEqual([]);
  });

  test.each([
    ["no reason", { outcome: "ABORTED" }],
    ["blank reason", { outcome: "ABORTED", reason: " " }],
    ["long reason", { outcome: "ABORTED", reason: "x".repeat(201) }],
    ["players", { outcome: "ABORTED", reason: "Crash", players: [mia] }],
  ])("rejects %s", (_, body) => {
    expect(resultErrors(body)).not.toEqual([]);
  });
});

test("rejects an outcome that does not exist", () => {
  expect(resultErrors({ outcome: "WON", players: [mia] })).not.toEqual([]);
});

test("a ticket is required to redeem it", () => {
  expect(requestErrors("POST /tickets/redeem", {})).toEqual([" required"]);
});

// Within v1 the hub may add fields, so games must not depend on their absence.
test("hub responses may gain fields", () => {
  const body = { action: "CONTINUE", addedLater: true };
  expect(responseErrors("POST /heartbeat", "200", body)).toEqual([]);
});

test.each(operations)("%s reports errors as Problem Details", (operation) => {
  const problem = {
    type: "about:blank",
    title: "Instance token is invalid",
    status: 401,
    code: "TOKEN_INVALID",
  };
  expect(responseErrors(operation, "401", problem)).toEqual([]);
  expect(
    responseErrors(operation, "401", { ...problem, code: undefined }),
  ).not.toEqual([]);
});
