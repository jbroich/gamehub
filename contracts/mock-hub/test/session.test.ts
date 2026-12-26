import { describe, expect, test } from "vitest";
import { startHub } from "./hub.ts";

describe("session", () => {
  test("has as many participants as the game needs, the first one is the host", async () => {
    const { call } = await startHub();
    const { status, body } = await call("GET /session");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      gameId: "quiz-battle",
      gameVersion: "1.0.0",
      // 120 minutes after the start, as the manifest says.
      endsAt: "2027-01-10T21:30:00.000Z",
      players: [
        { displayName: "Mia", host: true },
        { displayName: "Jonas", host: false },
      ],
    });
  });

  test("can have more participants", async () => {
    const { call } = await startHub({ playerCount: 8 });
    const { body } = await call("GET /session");
    const players = body?.["players"] as { playerId: string }[];
    expect(new Set(players.map((p) => p.playerId)).size).toBe(8);
  });

  test.each([1, 9])("refuses %i participants for 2 to 8 players", async (n) => {
    await expect(startHub({ playerCount: n })).rejects.toThrow("2 to 8");
  });
});

describe("instance token", () => {
  test.each([
    "GET /session",
    "POST /tickets/redeem",
    "POST /heartbeat",
    "PUT /result",
  ])("%s is denied without the right token", async (operation) => {
    const { call, state } = await startHub();
    const answer = await call(operation, undefined, {
      Authorization: "Bearer wrong",
    });
    expect(answer.status).toBe(401);
    expect(answer.body).toMatchObject({ code: "TOKEN_INVALID" });
    expect((await state()).violations).toMatchObject([{ rule: "GAME_API" }]);
  });
});
