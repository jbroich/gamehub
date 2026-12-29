import { randomBytes } from "node:crypto";
import { get } from "node:http";
import { connect, createServer, type Server } from "node:net";
import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { Docker } from "./docker.ts";
import { gameEnvironment, localHubUrl } from "./environment.ts";
import type { Manifest } from "./manifest.ts";
import { createMockHub, type MockHub } from "./server.ts";
import type { Rule } from "./session.ts";

/** Long enough for several heartbeats and for a one-time code to expire. */
const observationSeconds = 60;
/** As in the real hub, players see the final screen for this long. */
const gracePeriodSeconds = 60;
/** A script may finish just before the game submits its result. */
const settleSeconds = 5;

export interface CheckOptions {
  manifest: Manifest;
  image: string;
  gameUrl: string;
  playerCount?: number;
  startTimeoutSeconds: number;
  timeoutSeconds: number;
  /** Whether anything that was not checked counts as a failure. */
  strict: boolean;
  hubPort: number;
  gamePort: number;
  /** Ends the check early. It still reports and cleans up. */
  signal: AbortSignal;
  print: (text: string) => void;
}

export interface CheckReport {
  passed: boolean;
  text: string;
}

/** Runs the image like the real hub and reports what it does wrong. */
export async function runCheck(options: CheckOptions): Promise<CheckReport> {
  const { manifest, image, gameUrl, signal, print } = options;
  const docker = new Docker();
  const id = hostname();
  const network = `gamehub-check-${id}`;
  const labels = { "gamehub.dev/check": id };
  const instanceToken = randomBytes(32).toString("base64url");

  const ready = Promise.withResolvers<void>();
  const report = Promise.withResolvers<CheckReport>();
  // Both may fail before anyone waits for them.
  ready.promise.catch(() => {});
  report.promise.catch(() => {});
  let finishRequestedAt: number | undefined;
  const hub = createMockHub({
    manifest,
    instanceToken,
    gameUrl,
    outageAtResult: true,
    ...(options.playerCount ? { playerCount: options.playerCount } : {}),
    check: {
      ready: ready.promise,
      finish: () => {
        finishRequestedAt ??= Date.now();
        return report.promise;
      },
    },
  });
  const { session } = hub;
  const cleanups: (() => Promise<unknown>)[] = [];

  /** Returns the seconds until the game was ready, or undefined. */
  async function waitUntilReady(
    container: string,
    address: string,
  ): Promise<number | undefined> {
    const startedAt = Date.now();
    const { startTimeoutSeconds } = options;
    const url = `http://${address}:${manifest.port}${manifest.healthEndpoint}`;
    let lastAnswer = "no answer";
    while (!signal.aborted) {
      if (await reportStopped(container)) return undefined;
      const status = await statusOf(url);
      if (status === 200) return (Date.now() - startedAt) / 1000;
      if (status !== undefined) lastAnswer = `status ${status}`;
      if (Date.now() - startedAt > startTimeoutSeconds * 1000) {
        session.violate(
          "HEALTH",
          `${manifest.healthEndpoint} did not return 200 within ${startTimeoutSeconds} s, last: ${lastAnswer}`,
        );
        return undefined;
      }
      await sleep(250);
    }
    return undefined;
  }

  async function reportStopped(container: string): Promise<boolean> {
    const state = await docker.stateOf(container);
    if (state.Running) return false;
    const reason = state.OOMKilled
      ? `because it needed more than ${manifest.resources.memory} of memory`
      : `with exit code ${state.ExitCode}`;
    session.violate("HEALTH", `The container stopped on its own ${reason}`);
    return true;
  }

  async function observe(container: string): Promise<void> {
    const readyAt = Date.now();
    const secondsSince = (time: number) => (Date.now() - time) / 1000;
    let endedAt: number | undefined;
    while (!signal.aborted) {
      const observed = secondsSince(readyAt) >= observationSeconds;
      if (session.ended) {
        if (!endedAt)
          print("Result received, waiting for the players to leave");
        endedAt ??= Date.now();
        if (finishRequestedAt) return;
        if (secondsSince(endedAt) >= gracePeriodSeconds) return;
      } else {
        if (await reportStopped(container)) return;
        // The game has no reason to submit a wrong result again.
        if (session.violations.some((v) => v.rule === "RESULT")) return;
        if (secondsSince(readyAt) >= options.timeoutSeconds) return;
        const settled =
          finishRequestedAt !== undefined &&
          secondsSince(finishRequestedAt) >= settleSeconds &&
          !session.awaitsGame;
        if (observed && (settled || !hub.visited)) return;
      }
      await sleep(250);
    }
  }

  async function startContainer(): Promise<string> {
    await docker.createInternalNetwork(network, labels);
    cleanups.push(() => docker.removeNetwork(network));
    await docker.connect(network, id, "hub");
    cleanups.push(() => docker.disconnect(network, id));
    const memory = Number.parseInt(manifest.resources.memory) * 1024 * 1024;
    // Docker counts in billionths of a core, the manifest in thousandths.
    const cpu = Number.parseInt(manifest.resources.cpu) * 1_000_000;
    const environment = gameEnvironment({
      manifest,
      instanceToken,
      gameUrl,
      hubUrl: `http://hub:${options.hubPort}`,
      sessionId: session.sessionId,
    });
    const container = await docker.createContainer({
      Image: image,
      Env: Object.entries(environment).map(([key, value]) => `${key}=${value}`),
      Labels: labels,
      HostConfig: {
        NetworkMode: network,
        ReadonlyRootfs: true,
        // Kubernetes allows executing files there, Docker does not by default.
        Tmpfs: { "/tmp": "rw,exec,mode=1777" },
        CapDrop: ["ALL"],
        SecurityOpt: ["no-new-privileges"],
        Memory: memory,
        MemorySwap: memory,
        // Docker refuses more than the machine has.
        NanoCpus: Math.min(cpu, (await docker.cpuCount()) * 1e9),
      },
    });
    cleanups.push(() => docker.removeContainer(container));
    await docker.startContainer(container);
    return container;
  }

  async function check(): Promise<CheckReport> {
    let user = await docker.userOfImage(image);
    if (user === undefined) {
      print(`Downloading ${image}`);
      await docker.pull(image, signal);
      user = (await docker.userOfImage(image)) ?? "";
    }
    const rootMistake = mistakeInUser(user);
    if (rootMistake) session.violate("NON_ROOT", rootMistake);

    print(`Starting ${image}`);
    const container = await startContainer();
    const address = await docker.addressOf(container, network);
    const readyAfter = await waitUntilReady(container, address);
    if (readyAfter !== undefined) {
      const proxy = await forward(options.gamePort, address, manifest.port);
      cleanups.push(async () => proxy.close());
      session.instanceRuns();
      ready.resolve();
      print(`The game is ready, choose a player at ${localHubUrl}`);
      await observe(container);
    }
    const unhealthy = session.violations.some((v) => v.rule === "HEALTH");
    const logs = unhealthy ? await docker.logsOf(container) : "";
    return createReport(options, hub, { user, readyAfter, logs });
  }

  async function cleanUp(): Promise<void> {
    ready.reject(new Error("The game is not running"));
    for (const cleanup of cleanups.reverse()) {
      await cleanup().catch((error: unknown) =>
        print(`Cleanup failed: ${String(error)}`),
      );
    }
  }

  try {
    await hub.listen(options.hubPort);
    const result = await check().finally(cleanUp);
    // Only now, because the mock hub may be removed right after the answer.
    report.resolve(result);
    return result;
  } catch (error) {
    report.reject(error);
    throw error;
  } finally {
    await hub.close();
  }
}

function mistakeInUser(user: string): string | undefined {
  const name = user.split(":")[0] ?? "";
  if (name === "") return "The image does not set USER and runs as root";
  if (!/^\d+$/.test(name)) {
    return `USER is '${name}', but the cluster only recognizes numbers as non-root`;
  }
  return Number(name) === 0 ? "The image runs as root" : undefined;
}

function statusOf(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const call = get(url, { timeout: 2000 }, (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    call.on("timeout", () => call.destroy());
    call.on("error", () => resolve(undefined));
  });
}

/** Makes the game reachable, because its own network has no way out. */
function forward(port: number, host: string, target: number): Promise<Server> {
  const server = createServer((browser) => {
    const game = connect(target, host);
    browser.pipe(game).pipe(browser);
    browser.on("error", () => game.destroy());
    browser.on("close", () => game.destroy());
    game.on("error", () => browser.destroy());
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => resolve(server));
  });
}

function createReport(
  { manifest, image, strict, signal }: CheckOptions,
  { session }: MockHub,
  facts: { user: string; readyAfter: number | undefined; logs: string },
): CheckReport {
  const { violations } = session;
  const joined = session.players.filter((player) => session.hasJoined(player));
  const { heartbeats, longestGapSeconds, result, rounds, status } = session;
  // A session with rounds may go on for hours, so its end is not required.
  function describeResult(): string | undefined {
    if (!result && rounds.length === 0) return undefined;
    const reports = [
      ...(rounds.length > 0 ? [`${rounds.length} rounds`] : []),
      ...(result ? [status] : []),
    ];
    return `${reports.join(", ")}, delivered despite an outage`;
  }

  // Each entry describes what was seen, or is undefined if there was nothing.
  const observations: Record<Rule, [name: string, seen: string | undefined]> = {
    NON_ROOT: ["Non-root user", `User ${facts.user}`],
    HEALTH: [
      "Health check",
      facts.readyAfter === undefined
        ? undefined
        : `Ready after ${facts.readyAfter.toFixed(1)} s`,
    ],
    TICKET: [
      "One-time codes",
      joined.length > 0
        ? `${joined.length} of ${session.players.length} players joined`
        : undefined,
    ],
    HEARTBEAT: [
      "Heartbeat",
      // One alone says nothing about the interval, unless the game was short.
      heartbeats > 1 || (heartbeats === 1 && result)
        ? `${heartbeats} received, longest gap ${longestGapSeconds} s`
        : undefined,
    ],
    RESULT: ["Result", describeResult()],
    GAME_API: ["Game API", undefined],
  };
  let unchecked = 0;
  const lines = Object.entries(observations).flatMap(([rule, [name, seen]]) => {
    const line = (mark: string, text: string) =>
      `${mark} ${name.padEnd(16)}${text}`;
    const broken = violations.filter((violation) => violation.rule === rule);
    if (broken.length > 0) return broken.map((v) => line("✗", v.message));
    if (seen !== undefined) return line("✓", seen);
    // Not a check of its own, but the place for mistakes in any other call.
    if (rule === "GAME_API") return [];
    unchecked++;
    return line("–", "Not checked");
  });
  // Whoever stops the check early must not mistake it for a success.
  const interrupted = signal.aborted && !session.ended;
  const failed = violations.length > 0 || (strict && unchecked > 0);
  const passed = !failed && !interrupted;
  let verdict = passed ? "PASSED" : failed ? "FAILED" : "INTERRUPTED";
  if (unchecked > 0) {
    verdict += `, ${unchecked} not checked${strict ? " (strict mode)" : ""}`;
  }
  const title = `Check of ${manifest.name} ${manifest.version} (${image})`;
  const logs = facts.logs ? ["", "Last output of the game:", facts.logs] : [];
  const text = ["", title, "", ...lines, "", verdict, ...logs, ""].join("\n");
  return { passed, text };
}
