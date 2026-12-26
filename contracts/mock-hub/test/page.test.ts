import { expect, test } from "vitest";
import { playerIds, startHub } from "./hub.ts";

test("the page for developers is served at the start address", async () => {
  const { address } = await startHub();
  const response = await fetch(address);
  expect(response.headers.get("content-type")).toContain("text/html");
  expect(await response.text()).toContain("<title>Mock hub</title>");
});

test("a new session starts from scratch with the same access for the game", async () => {
  const { call, control, openLink, redeem, state } = await startHub();
  const before = await call("GET /session");
  const oldPlayers = await playerIds(call);
  const oldTicket = await openLink(1);
  await redeem(await openLink(2));
  await control("outage", { mode: "UNAVAILABLE" });
  await control("cancel");

  expect((await control("new-session")).status).toBe(204);

  expect(await state()).toMatchObject({
    status: "RUNNING",
    outage: "NONE",
    players: [{ joined: false }, { joined: false }],
    violations: [],
  });
  const after = await call("GET /session");
  expect(after.body?.["sessionId"]).toBe(before.body?.["sessionId"]);
  expect(oldPlayers).not.toContain((await playerIds(call))[0]);
  expect((await redeem(oldTicket)).status).toBe(422);
});

test("developers see which environment variables their game needs", async () => {
  const { address, call } = await startHub();
  const { body } = await call("GET /session");
  const state = (await (await fetch(`${address}/state`)).json()) as {
    environment: unknown;
  };
  expect(state.environment).toEqual({
    PORT: "8080",
    GAMEHUB_API_URL: "http://localhost:8081/game-api/v1",
    GAMEHUB_INSTANCE_TOKEN: "test-token",
    GAMEHUB_SESSION_ID: body?.["sessionId"],
    GAMEHUB_PUBLIC_URL: "http://localhost:8080",
    GAMEHUB_RETURN_URL: "http://localhost:8081/",
  });
});

test("another website cannot operate the mock hub", async () => {
  const { address, state } = await startHub();
  // Without permission, browsers only send forms and plain text across sites.
  const response = await fetch(`${address}/control/cancel`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: "{}",
  });
  expect(response.status).toBe(400);
  expect((await state()).status).toBe("RUNNING");
});
