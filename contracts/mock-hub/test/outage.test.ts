import { describe, expect, test } from "vitest";
import { playerIds, startHub } from "./hub.ts";

const aborted = { outcome: "ABORTED", reason: "Not enough players joined" };

function plainHeartbeat(address: string) {
  return fetch(`${address}/game-api/v1/heartbeat`, {
    method: "POST",
    headers: { Authorization: "Bearer test-token" },
  });
}

describe("outage switched on by the developer", () => {
  test("the hub is unreachable until it is switched off", async () => {
    const { address, control, call, state } = await startHub();
    await control("outage", { mode: "UNREACHABLE" });
    await expect(plainHeartbeat(address)).rejects.toThrow();
    expect((await state()).outage).toBe("UNREACHABLE");
    await control("outage", { mode: "NONE" });
    expect((await call("POST /heartbeat")).status).toBe(200);
  });

  test("the hub answers 503", async () => {
    const { address, control } = await startHub();
    await control("outage", { mode: "UNAVAILABLE" });
    expect((await plainHeartbeat(address)).status).toBe(503);
  });

  test("a result sent during the outage does not count", async () => {
    const { address, control, call, state } = await startHub();
    await control("outage", { mode: "UNAVAILABLE" });
    await fetch(`${address}/game-api/v1/result`, {
      method: "PUT",
      headers: {
        Authorization: "Bearer test-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(aborted),
    });
    expect((await state()).status).toBe("RUNNING");
    await control("outage", { mode: "NONE" });
    expect((await call("PUT /result", aborted)).status).toBe(200);
  });

  test("a game that keeps trying to send heartbeats is not blamed", async () => {
    const { address, control, call, pass, state } = await startHub();
    await call("POST /heartbeat");
    await control("outage", { mode: "UNAVAILABLE" });
    pass(20);
    await plainHeartbeat(address);
    pass(20);
    await control("outage", { mode: "NONE" });
    await call("POST /heartbeat");
    expect((await state()).violations).toEqual([]);
  });

  test("a game that cannot redeem a code in time is not blamed", async () => {
    const { address, control, openLink, redeem, pass, state } =
      await startHub();
    const ticket = await openLink(1);
    await control("outage", { mode: "UNAVAILABLE" });
    await fetch(`${address}/game-api/v1/tickets/redeem`, {
      method: "POST",
      headers: {
        Authorization: "Bearer test-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ticket }),
    });
    pass(61);
    await control("outage", { mode: "NONE" });
    expect((await redeem(ticket)).status).toBe(422);
    const { violations } = await state();
    expect(violations.filter((v) => v.rule === "TICKET")).toEqual([]);
  });

  test.each([{ mode: "SOMETIMES" }, {}])("refuses %o", async (body) => {
    const { control, state } = await startHub();
    expect((await control("outage", body)).status).toBe(400);
    expect((await state()).outage).toBe("NONE");
  });
});

describe("outage when the result arrives", () => {
  async function startedGame() {
    const started = await startHub({ outageAtResult: true });
    const submit = (body: unknown) =>
      fetch(`${started.address}/game-api/v1/result`, {
        method: "PUT",
        headers: {
          Authorization: "Bearer test-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    return { ...started, submit };
  }

  test("only the third attempt gets through", async () => {
    const { submit, state } = await startedGame();
    await expect(submit(aborted)).rejects.toThrow();
    expect((await submit(aborted)).status).toBe(503);
    expect((await state()).status).toBe("RUNNING");
    expect((await submit(aborted)).status).toBe(200);
    expect(await state()).toMatchObject({ status: "ABORTED", violations: [] });
  });

  test("a game that gives up is noticed after a minute", async () => {
    const { submit, pass, call, state } = await startedGame();
    await expect(submit(aborted)).rejects.toThrow();
    for (let i = 0; i < 4; i++) {
      pass(15);
      await call("POST /heartbeat");
    }
    expect((await state()).violations).toEqual([]);
    pass(1);
    expect((await state()).violations).toMatchObject([{ rule: "RESULT" }]);
  });

  test("nobody expects another attempt after the host cancelled", async () => {
    const { submit, control, pass, state } = await startedGame();
    await expect(submit(aborted)).rejects.toThrow();
    await control("cancel");
    pass(61);
    expect((await state()).violations).toEqual([]);
  });

  // The hub may have stored the first attempt before the connection was lost.
  test("a retry with a different result is a violation", async () => {
    const { submit, state } = await startedGame();
    await expect(submit(aborted)).rejects.toThrow();
    await submit({ outcome: "ABORTED", reason: "Something else" });
    expect((await state()).violations).toMatchObject([{ rule: "RESULT" }]);
  });

  test("a wrong result is noticed at the first attempt", async () => {
    const { submit, call, state } = await startedGame();
    const [mia] = await playerIds(call);
    const players = [{ playerId: mia, placement: 1 }];
    await expect(submit({ outcome: "COMPLETED", players })).rejects.toThrow();
    const { violations } = await state();
    expect(violations).toMatchObject([{ rule: "RESULT" }]);
    expect(violations[0]?.message).toContain("Jonas is missing");
  });
});
