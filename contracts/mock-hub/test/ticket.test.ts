import { expect, test } from "vitest";
import { playerIds, startHub } from "./hub.ts";

test("the link of a test player leads into the game with a code", async () => {
  const { address } = await startHub();
  const response = await fetch(`${address}/play/1`, { redirect: "manual" });
  expect(response.status).toBe(303);
  // 256 bits need 43 characters.
  expect(response.headers.get("location")).toMatch(
    /^http:\/\/localhost:8080\/#gamehub_ticket=[\w-]{43}$/,
  );
});

test("there is no link for a player outside the session", async () => {
  const { address } = await startHub();
  expect((await fetch(`${address}/play/3`)).status).toBe(404);
});

test("a code tells the game who the player is", async () => {
  const { call, openLink, redeem, state } = await startHub();
  const [, jonas] = await playerIds(call);
  const { status, body } = await redeem(await openLink(2));
  expect(status).toBe(200);
  expect(body).toEqual({ playerId: jonas, displayName: "Jonas", host: false });
  expect((await state()).players).toMatchObject([
    { name: "Mia", joined: false },
    { name: "Jonas", joined: true },
  ]);
});

test("a player who comes back gets a new code and keeps the ID", async () => {
  const { openLink, redeem } = await startHub();
  const first = await redeem(await openLink(1));
  const second = await redeem(await openLink(1));
  expect(second).toEqual(first);
});

test("a code works only once, even if both attempts arrive together", async () => {
  const { openLink, redeem, state } = await startHub();
  const ticket = await openLink(1);
  const answers = await Promise.all([redeem(ticket), redeem(ticket)]);
  expect(answers.map((a) => a.status).toSorted()).toEqual([200, 422]);
  expect((await state()).violations).toMatchObject([
    { rule: "TICKET", message: expect.stringContaining("Mia") as string },
  ]);
});

test("a code expires after 60 seconds", async () => {
  const { openLink, redeem, pass, state } = await startHub();
  const inTime = await openLink(1);
  const late = await openLink(2);
  pass(60);
  expect((await redeem(inTime)).status).toBe(200);
  pass(1);
  const answer = await redeem(late);
  expect(answer.status).toBe(422);
  expect(answer.body).toMatchObject({ code: "TICKET_INVALID" });
  expect((await state()).violations).toMatchObject([{ rule: "TICKET" }]);
});

test("a game that ignores the code is noticed", async () => {
  const { openLink, pass, state } = await startHub();
  await openLink(1);
  pass(60);
  expect((await state()).violations).toEqual([]);
  pass(1);
  expect((await state()).violations).toMatchObject([{ rule: "TICKET" }]);
});

test("a second attempt of the player makes up for an unused code", async () => {
  const { openLink, redeem, pass, state } = await startHub();
  await openLink(1);
  await redeem(await openLink(1));
  pass(61);
  const { violations } = await state();
  expect(violations.filter((v) => v.rule === "TICKET")).toEqual([]);
});

test("an unknown code is refused", async () => {
  const { redeem } = await startHub();
  expect((await redeem("made-up")).body).toMatchObject({
    code: "TICKET_INVALID",
  });
});

test.each([
  ["no code", {}],
  ["a misspelled field", { ticket: "x", player: 1 }],
])("a request with %s names the problem", async (_, body) => {
  const { call, state } = await startHub();
  const answer = await call("POST /tickets/redeem", body);
  expect(answer.status).toBe(400);
  expect(answer.body).toMatchObject({ code: "REQUEST_INVALID" });
  expect(answer.body?.["detail"]).toMatch(/ticket|player/);
  expect((await state()).violations).toMatchObject([{ rule: "TICKET" }]);
});

test("a request that is not JSON is refused", async () => {
  const { call } = await startHub();
  const answer = await call(
    "POST /tickets/redeem",
    { ticket: "x" },
    { "Content-Type": "text/plain" },
  );
  expect(answer.body).toMatchObject({ code: "REQUEST_INVALID" });
});

test("codes never appear in the state shown to developers", async () => {
  const { address, openLink, redeem } = await startHub();
  const ticket = await openLink(1);
  await redeem(ticket);
  await redeem(ticket);
  const state = await (await fetch(`${address}/state`)).text();
  expect(state).not.toContain(ticket);
});
