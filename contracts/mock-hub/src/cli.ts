import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { runCheck } from "./check.ts";
import { gameEnvironment, localHubUrl } from "./environment.ts";
import { parseManifest, type Manifest } from "./manifest.ts";
import { createMockHub } from "./server.ts";

const usage = `Mock hub for games that implement the GameHub Game Contract

Usage:
  (no command)   Simulate the hub while you develop your game
  check          Start your image and check it against the Game Contract

Options:
  --manifest <path>          Default: /manifest.json
  --players <number>         Number of test players, default: minPlayers
  --game-url <url>           Address of the game in your browser

Options for check:
  --image <image>            Default: image from the manifest
  --strict                   Fail if something was not checked
  --start-timeout <seconds>  Until the game is ready, default: 180
  --timeout <minutes>        Until the check ends by itself, default: 30
`;

const hubPort = 8081;
/** Port on which a check makes the game available. */
const gamePort = 8080;

function readManifest(path: string): Manifest {
  let content: unknown;
  try {
    content = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read the manifest ${path}: ${String(error)}`);
  }
  return parseManifest(content);
}

function positiveNumber(option: string, text: string): number {
  const value = Number(text);
  if (!(value > 0)) throw new Error(`--${option} must be a positive number`);
  return value;
}

/** Without a trailing slash, because `Origin` has none either. */
function gameOrigin(text: string): string {
  // `localhost:5173` is a valid URL as well, with `localhost` as its protocol.
  if (!/^https?:\/\//.test(text) || !URL.canParse(text)) {
    throw new Error("--game-url must start with http:// or https://");
  }
  return new URL(text).origin;
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      manifest: { type: "string", default: "/manifest.json" },
      players: { type: "string" },
      "game-url": { type: "string" },
      image: { type: "string" },
      strict: { type: "boolean", default: false },
      "start-timeout": { type: "string", default: "180" },
      timeout: { type: "string", default: "30" },
      help: { type: "boolean", default: false },
    },
  });
  const [command, ...rest] = positionals;
  if (values.help) {
    console.log(usage);
    return;
  }
  if (rest.length > 0 || (command !== undefined && command !== "check")) {
    throw new Error(`Unknown command: ${positionals.join(" ")}\n\n${usage}`);
  }

  const manifest = readManifest(values.manifest);
  const players = values.players
    ? { playerCount: positiveNumber("players", values.players) }
    : {};
  const stop = new AbortController();
  // The first signal ends in an orderly way, the second one immediately.
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      stop.abort();
      process.once(signal, () => process.exit(130));
    });
  }

  if (command === "check") {
    const report = await runCheck({
      ...players,
      manifest,
      image: values.image ?? manifest.image,
      gameUrl: gameOrigin(values["game-url"] ?? `http://localhost:${gamePort}`),
      startTimeoutSeconds: positiveNumber(
        "start-timeout",
        values["start-timeout"],
      ),
      timeoutSeconds: positiveNumber("timeout", values.timeout) * 60,
      strict: values.strict,
      hubPort,
      gamePort,
      signal: stop.signal,
      print: (text) => console.log(text),
    });
    console.log(report.text);
    process.exitCode = report.passed ? 0 : 1;
    return;
  }

  const options = {
    ...players,
    manifest,
    gameUrl: gameOrigin(
      values["game-url"] ?? `http://localhost:${manifest.port}`,
    ),
    // Fixed, so that the settings of the game survive a restart of the hub.
    instanceToken: "local-instance-token",
    sessionId: "00000000-0000-4000-8000-000000000000",
  };
  const hub = createMockHub(options);
  await hub.listen(hubPort);
  const environment = gameEnvironment({ ...options, hubUrl: localHubUrl });
  console.log(`Mock hub for ${manifest.name}: ${localHubUrl}\n`);
  console.log("Start your game with these environment variables:\n");
  for (const [name, value] of Object.entries(environment)) {
    console.log(`${name}=${value}`);
  }
  stop.signal.addEventListener("abort", () => void hub.close());
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
