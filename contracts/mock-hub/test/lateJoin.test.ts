import { expect, test } from "vitest";
import { readJson } from "../../validation/files.ts";
import { parseManifest } from "../src/manifest.ts";
import { playerIds, startHub } from "./hub.ts";

const startGame = (changes: Record<string, unknown> = {}) =>
  startHub({
    manifest: parseManifest({
      ...readJson("game-manifest/examples/quiz-battle.json"),
      maxPlayers: 3,
      lateJoin: true,
      ...changes,
    }),
  });

test("a late player joins through the next link", async () => {
  const { openLink, redeem, call, state } = await startGame();
  expect((await state()).nextLatePlayer).toBe("Lena");

  const ticket = await openLink(3);

  expect(await playerIds(call)).toHaveLength(2);
  const lena = await redeem(ticket);
  expect(lena.body).toMatchObject({ displayName: "Lena", host: false });
  expect(await playerIds(call)).toContain(lena.body?.["playerId"]);
  expect(await state()).toMatchObject({
    players: [{ name: "Mia" }, { name: "Jonas" }, { name: "Lena" }],
    violations: [],
  });
});

test("whoever comes back is still the same late player", async () => {
  const { openLink, redeem } = await startGame();
  const first = await redeem(await openLink(3));
  expect((await redeem(await openLink(3))).body).toEqual(first.body);
});

test.each([[true], [false]])(
  "a late player may be in the result: %s",
  async (isIncluded) => {
    const { openLink, redeem, call, state } = await startGame();
    await redeem(await openLink(3));
    const ids = await playerIds(call);

    const answer = await call("PUT /result", {
      outcome: "COMPLETED",
      players: (isIncluded ? ids : ids.slice(0, 2)).map((playerId) => ({
        playerId,
        placement: 1,
      })),
    });

    expect(answer.status).toBe(200);
    expect((await state()).violations).toEqual([]);
  },
);

test.each([
  ["the game does not allow it", { lateJoin: false }, 3],
  ["the game is full", { maxPlayers: 2 }, 3],
  ["somebody before them is missing", { maxPlayers: 8 }, 4],
])("nobody joins late if %s", async (_, changes, number) => {
  const { address, state } = await startGame(changes);
  const response = await fetch(`${address}/play/${number}`, {
    redirect: "manual",
  });
  expect(response.status).toBe(404);
  expect((await state()).players).toHaveLength(2);
});

test("nobody joins late after the end", async () => {
  const { address, control, state } = await startGame();
  await control("cancel");
  expect((await state()).nextLatePlayer).toBeUndefined();
  const response = await fetch(`${address}/play/3`, { redirect: "manual" });
  expect(response.status).toBe(404);
});
