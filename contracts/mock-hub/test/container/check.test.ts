import { execFile, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

// Runs the published image against real game containers, as a game's own
// pipeline would.
const run = promisify(execFile);
const contracts = fileURLToPath(new URL("../../../", import.meta.url));
const mockHub = "gamehub-mock-hub:test";

const mistakes = [
  "none",
  "crash",
  "never-ready",
  "no-heartbeat",
  "ignores-code",
  "gives-up",
  "forgets-player",
];

function build(tag: string, folder: string, ...options: string[]) {
  execFileSync("docker", [
    "build",
    "--quiet",
    "--tag",
    tag,
    ...options,
    folder,
  ]);
}

beforeAll(() => {
  build(mockHub, contracts, "--file", `${contracts}/mock-hub/Dockerfile`);
  const game = `${contracts}/mock-hub/test/game`;
  for (const mistake of mistakes) {
    build(`game:${mistake}`, game, "--build-arg", `MISTAKE=${mistake}`);
  }
  build("game:root", game, "--build-arg", "RUN_AS=0");
  build("game:named-user", game, "--build-arg", "RUN_AS=node");
}, 300_000);

const started: string[] = [];

afterAll(async () => {
  if (started.length > 0) await run("docker", ["rm", "--force", ...started]);
});

interface Outcome {
  passed: boolean;
  report: string;
}

/** Starts a check and returns its addresses on this machine. */
async function startCheck(image: string, ...options: string[]) {
  const name = `check-test-${randomUUID()}`;
  await run("docker", [
    "run",
    "--detach",
    `--name=${name}`,
    "--user=root",
    "--volume=/var/run/docker.sock:/var/run/docker.sock",
    `--volume=${contracts}/mock-hub/test/game/manifest.json:/manifest.json:ro`,
    "--publish=127.0.0.1::8080",
    "--publish=127.0.0.1::8081",
    mockHub,
    "check",
    `--image=${image}`,
    ...options,
  ]);
  started.push(name);
  const addressOf = async (port: number) =>
    `http://${(await run("docker", ["port", name, `${port}`])).stdout.trim()}`;
  return {
    name,
    game: await addressOf(8080),
    hub: await addressOf(8081),
  };
}

type Check = Awaited<ReturnType<typeof startCheck>>;

async function outcomeOf({ name }: Check): Promise<Outcome> {
  const exitCode = (await run("docker", ["wait", name])).stdout.trim();
  const { stdout, stderr } = await run("docker", ["logs", name]);
  return { passed: exitCode === "0", report: stdout + stderr };
}

async function openLink({ hub }: Check, player: number): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`${hub}/play/${player}`, {
        redirect: "manual",
      });
      const { hash } = new URL(response.headers.get("location") ?? "");
      return new URLSearchParams(hash.slice(1)).get("gamehub_ticket") ?? "";
    } catch (error) {
      // The container of the mock hub itself needs a moment to start.
      if (attempt === 20) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

async function joinAll(check: Check): Promise<void> {
  for (const player of [1, 2]) {
    const ticket = await openLink(check, player);
    await fetch(`${check.game}/join`, {
      method: "POST",
      body: JSON.stringify({ ticket }),
    });
  }
}

async function play(check: Check): Promise<void> {
  await joinAll(check);
  await fetch(`${check.game}/end`, { method: "POST" });
}

function finish({ hub }: Check): Promise<Response> {
  return fetch(`${hub}/finish`, { method: "POST" });
}

/** Containers and networks the check created and did not remove. */
async function leftoversOf({ name }: Check): Promise<string> {
  const hostname = "--format={{.Config.Hostname}}";
  const { stdout: id } = await run("docker", ["inspect", hostname, name]);
  const filter = `--filter=label=gamehub.dev/check=${id.trim()}`;
  const found = await Promise.all([
    run("docker", ["ps", "--all", "--quiet", filter]),
    run("docker", ["network", "ls", "--quiet", filter]),
  ]);
  return found.map(({ stdout }) => stdout).join("");
}

describe.concurrent("check", { timeout: 180_000 }, () => {
  test("a correct game passes, even in strict mode", async () => {
    const check = await startCheck("game:none", "--strict");
    await play(check);
    const response = await finish(check);
    const report = await response.text();
    expect(response.status).toBe(200);
    expect(report.match(/✓/g)).toHaveLength(5);
    expect(await outcomeOf(check)).toMatchObject({ passed: true });
  });

  test.each(["finished", "stopped"])(
    "leaves nothing behind once it is %s",
    async (end) => {
      const check = await startCheck("game:forgets-player");
      await play(check);
      if (end === "finished") await finish(check);
      else await run("docker", ["stop", check.name]);
      expect(await leftoversOf(check)).toBe("");
    },
  );

  test("without a script, join and result are marked as not checked", async () => {
    const check = await startCheck("game:none");
    const { passed, report } = await outcomeOf(check);
    expect(passed).toBe(true);
    expect(report).toMatch(/✓ Heartbeat/);
    expect(report).toMatch(/– One-time codes +Not checked/);
    expect(report).toMatch(/– Result +Not checked/);
  });

  test("strict mode does not accept anything unchecked", async () => {
    const check = await startCheck("game:none", "--strict");
    await joinAll(check);
    const response = await finish(check);
    expect(response.status).toBe(422);
    expect(await response.text()).toMatch(/✓ One-time codes/);
    expect((await outcomeOf(check)).passed).toBe(false);
  });

  test.each([
    ["root", /✗ Non-root user .*root/],
    ["named-user", /✗ Non-root user .*'node'/],
    ["crash", /✗ Health check .*stopped[^]*does not even start/],
    ["never-ready", /✗ Health check .*503/],
    ["no-heartbeat", /✗ Heartbeat/],
  ])("game:%s fails without anyone playing", async (tag, expected) => {
    const check = await startCheck(`game:${tag}`, "--start-timeout=10");
    const { passed, report } = await outcomeOf(check);
    expect(report).toMatch(expected);
    expect(report.match(/✗/g)).toHaveLength(1);
    expect(passed).toBe(false);
  });

  test.each([
    ["ignores-code", /✗ One-time codes .*Mia/],
    ["gives-up", /✗ Result .*again/],
    ["forgets-player", /✗ Result .*Jonas is missing/],
  ])("game:%s fails once it is played", async (tag, expected) => {
    const check = await startCheck(`game:${tag}`);
    await (tag === "ignores-code" ? joinAll(check) : play(check));
    const response = await finish(check);
    expect(response.status).toBe(422);
    expect(await response.text()).toMatch(expected);
  });

  test("an interrupted check does not count as passed", async () => {
    const check = await startCheck("game:none");
    await openLink(check, 1);
    await run("docker", ["stop", check.name]);
    const { passed, report } = await outcomeOf(check);
    expect(report).toContain("INTERRUPTED");
    expect(passed).toBe(false);
  });

  test("a check stopped after the result still counts", async () => {
    const check = await startCheck("game:none");
    await play(check);
    await vi.waitFor(
      async () => {
        const { stdout } = await run("docker", ["logs", check.name]);
        expect(stdout).toContain("Result received");
      },
      { timeout: 20_000, interval: 250 },
    );
    await run("docker", ["stop", check.name]);
    expect((await outcomeOf(check)).passed).toBe(true);
  });

  test("an address without http:// is refused", async () => {
    const options = [
      "--rm",
      `--volume=${contracts}/mock-hub/test/game/manifest.json:/manifest.json:ro`,
    ];
    const check = run(
      "docker",
      ["run", ...options, mockHub, "--game-url=localhost:5173"],
      { timeout: 20_000 },
    );
    await expect(check).rejects.toThrow("--game-url");
  });

  test("a missing image is explained", async () => {
    const check = await startCheck("localhost:1/missing:1");
    const { passed, report } = await outcomeOf(check);
    expect(passed).toBe(false);
    expect(report).toContain("localhost:1/missing:1");
  });
});
