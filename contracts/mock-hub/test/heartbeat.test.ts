import { expect, test } from "vitest";
import { startHub } from "./hub.ts";

test("a running session continues", async () => {
  const { call } = await startHub();
  const { status, body } = await call("POST /heartbeat");
  expect(status).toBe(200);
  expect(body).toEqual({ action: "CONTINUE" });
});

test("a session cancelled by the host shuts the game down", async () => {
  const { call, control, state } = await startHub();
  await control("cancel");
  expect((await call("POST /heartbeat")).body).toEqual({ action: "SHUTDOWN" });
  expect((await state()).status).toBe("CANCELLED");
});

test("a heartbeat every 15 seconds is fine, even with some delay", async () => {
  const { call, pass, state } = await startHub();
  await call("POST /heartbeat");
  pass(15);
  await call("POST /heartbeat");
  pass(30);
  await call("POST /heartbeat");
  expect((await state()).violations).toEqual([]);
});

test("a gap of more than 30 seconds is a violation", async () => {
  const { call, pass, state } = await startHub();
  await call("POST /heartbeat");
  pass(40);
  await call("POST /heartbeat");
  const { violations } = await state();
  expect(violations).toMatchObject([{ rule: "HEARTBEAT" }]);
  expect(violations[0]?.message).toContain("40 s");
});

test("a gap is noticed while it is still going on, but never ends the session", async () => {
  const { call, pass, state } = await startHub();
  await call("POST /heartbeat");
  pass(100);
  const { violations, status } = await state();
  expect(violations).toMatchObject([{ rule: "HEARTBEAT" }]);
  expect(status).toBe("RUNNING");
});

test("a game that never sends heartbeats is noticed from its first call", async () => {
  const { call, pass, state } = await startHub();
  pass(600);
  expect((await state()).violations).toEqual([]);
  await call("GET /session");
  pass(31);
  expect((await state()).violations).toMatchObject([{ rule: "HEARTBEAT" }]);
});

test("nobody expects heartbeats after the end of the session", async () => {
  const { call, control, pass, state } = await startHub();
  await call("POST /heartbeat");
  await control("cancel");
  pass(100);
  expect((await state()).violations).toEqual([]);
});

test.each([
  [15, []],
  // Two intervals would be a gap anyway.
  [25, [{ rule: "HEARTBEAT" }]],
])(
  "a game over after %i s without any heartbeat",
  async (seconds, violations) => {
    const { call, pass, state } = await startHub();
    await call("GET /session");
    pass(seconds);
    await call("PUT /result", { outcome: "ABORTED", reason: "Nobody came" });
    expect((await state()).violations).toMatchObject(violations);
  },
);
