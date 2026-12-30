import { onTestFinished } from "vitest";
import { readJson } from "../../validation/files.ts";
import { responseErrors } from "../../validation/game-api.ts";
import { parseManifest } from "../src/manifest.ts";
import { createMockHub, type MockHubOptions } from "../src/server.ts";

export const token = "test-token";

interface State {
  status: string;
  outage: string;
  players: { name: string; joined: boolean }[];
  nextLatePlayer?: string;
  rounds: unknown[];
  result: unknown;
  violations: { rule: string; message: string }[];
}

/** A running mock hub whose clock only moves when the test says so. */
export async function startHub(options: Partial<MockHubOptions> = {}) {
  let now = Date.parse("2027-01-10T19:30:00Z");
  const hub = createMockHub({
    manifest: parseManifest(
      readJson("game-manifest/examples/quiz-battle.json"),
    ),
    instanceToken: token,
    gameUrl: "http://localhost:8080",
    now: () => now,
    ...options,
  });
  const address = `http://127.0.0.1:${await hub.listen(0)}`;
  onTestFinished(() => hub.close());

  /** Calls the Game API and makes sure that the answer follows the contract. */
  async function call(
    operation: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    const [method = "", path = ""] = operation.split(" ");
    const response = await fetch(`${address}/game-api/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    const json = text
      ? (JSON.parse(text) as Record<string, unknown>)
      : undefined;
    const deviations = responseErrors(
      operation.replace(/\/rounds\/[^/]+$/, "/rounds/{round}"),
      `${response.status}`,
      json,
    );
    if (deviations.length > 0) throw new Error(deviations.join(", "));
    return { status: response.status, body: json };
  }

  /** Follows the link of a test player like a browser and returns the code. */
  async function openLink(player: number): Promise<string> {
    const response = await fetch(`${address}/play/${player}`, {
      redirect: "manual",
    });
    const target = new URL(response.headers.get("location") ?? "");
    return (
      new URLSearchParams(target.hash.slice(1)).get("gamehub_ticket") ?? ""
    );
  }

  return {
    hub,
    address,
    call,
    openLink,
    pass: (seconds: number) => (now += seconds * 1000),
    redeem: (ticket: string) => call("POST /tickets/redeem", { ticket }),
    state: async () =>
      (await (await fetch(`${address}/state`)).json()) as State,
    control: (action: string, body: unknown = {}) =>
      fetch(`${address}/control/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
  };
}

export async function playerIds(
  call: Awaited<ReturnType<typeof startHub>>["call"],
): Promise<string[]> {
  const { body } = await call("GET /session");
  return (body?.["players"] as { playerId: string }[]).map((p) => p.playerId);
}
