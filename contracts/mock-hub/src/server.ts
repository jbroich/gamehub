import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { readContractFile } from "../../validation/files.ts";
import { gameEnvironment, localHubUrl } from "./environment.ts";
import type { CheckReport } from "./check.ts";
import type { Manifest } from "./manifest.ts";
import { outageModes, problem, Session, type Answer } from "./session.ts";

const apiPath = "/game-api/v1";
const page = readContractFile("mock-hub/src/page.html");

export interface MockHubOptions {
  manifest: Manifest;
  instanceToken: string;
  /** Address under which the browser reaches the game. */
  gameUrl: string;
  sessionId?: string;
  playerCount?: number;
  outageAtResult?: boolean;
  now?: () => number;
  /** Set if the mock hub checks a game instead of helping to develop it. */
  check?: {
    /** Player links wait for this. */
    ready: Promise<void>;
    finish: () => Promise<CheckReport>;
  };
}

export type MockHub = ReturnType<typeof createMockHub>;

export function createMockHub(options: MockHubOptions) {
  let session = new Session({ now: Date.now, ...options });
  let visited = false;

  async function answerGame(
    operation: string,
    request: IncomingMessage,
  ): Promise<Answer | "NO_ANSWER"> {
    if (request.headers.authorization !== `Bearer ${options.instanceToken}`) {
      session.violate(
        "GAME_API",
        `${operation} without a valid instance token`,
      );
      return problem(401, "TOKEN_INVALID", "Instance token is not valid");
    }
    session.instanceRuns();
    const round = /^PUT \/rounds\/([^/]+)$/.exec(operation)?.[1];
    const outage = session.outageFor(operation);
    if (outage !== "NONE") {
      if (operation === "PUT /result") {
        session.loseResult(await readJsonBody(request));
      }
      if (round !== undefined) session.loseRound(Number(round));
      if (operation === "POST /tickets/redeem") {
        session.loseRedemption(await readJsonBody(request));
      }
      // The attempt shows that the game is alive, although it gets no answer.
      if (operation === "POST /heartbeat") session.heartbeat();
      return outage === "UNREACHABLE"
        ? "NO_ANSWER"
        : problem(503, "UNAVAILABLE", "The hub is not available");
    }
    if (operation === "POST /heartbeat") return session.heartbeat();
    if (operation === "GET /session") return session.describe();
    if (operation === "POST /tickets/redeem") {
      return session.redeem(await readJsonBody(request));
    }
    if (operation === "PUT /result") {
      return session.submitResult(await readJsonBody(request));
    }
    if (round !== undefined) {
      return session.submitRound(Number(round), await readJsonBody(request));
    }
    session.violate("GAME_API", `${operation} is not part of the Game API`);
    return problem(404, "NOT_FOUND", "Not part of the Game API");
  }

  async function control(
    action: string,
    request: IncomingMessage,
  ): Promise<Answer> {
    // Other websites cannot send JSON here without permission, so they cannot
    // operate the mock hub of a developer who visits them.
    const body = await readJsonBody(request);
    if (body === undefined) {
      return problem(400, "REQUEST_INVALID", "Expected JSON");
    }
    if (action === "cancel") {
      session.cancel();
      return { status: 204 };
    }
    if (action === "new-session") {
      // The game keeps its environment variables, so the ID has to stay.
      const { sessionId } = session;
      session = new Session({ now: Date.now, ...options, sessionId });
      return { status: 204 };
    }
    if (action === "outage") {
      const mode = outageModes.find(
        (m) => m === (body as { mode?: unknown } | null)?.mode,
      );
      if (!mode) {
        const expected = `mode must be one of ${outageModes.join(", ")}`;
        return problem(400, "REQUEST_INVALID", expected);
      }
      session.outage = mode;
      return { status: 204 };
    }
    return problem(404, "NOT_FOUND", "Action does not exist");
  }

  async function answer(
    request: IncomingMessage,
  ): Promise<Answer | "NO_ANSWER"> {
    const { pathname } = new URL(request.url ?? "/", "http://hub");
    if (pathname.startsWith(`${apiPath}/`)) {
      const operation = `${request.method} ${pathname.slice(apiPath.length)}`;
      return answerGame(operation, request);
    }
    if (request.method === "POST" && pathname === "/finish" && options.check) {
      return finishCheck(options.check.finish);
    }
    const controllable = !options.check && pathname.startsWith("/control/");
    if (request.method === "POST" && controllable) {
      return control(pathname.slice("/control/".length), request);
    }
    const link = /^\/play\/(\d+)$/.exec(pathname);
    const player =
      request.method === "GET" && link
        ? session.findPlayer(Number(link[1]))
        : undefined;
    if (player) {
      visited = true;
      try {
        await options.check?.ready;
      } catch {
        return problem(503, "GAME_NOT_READY", "The game did not start");
      }
      const ticket = session.issueTicket(player);
      return redirect(`${options.gameUrl}/#gamehub_ticket=${ticket}`);
    }
    if (pathname === "/") {
      visited = true;
      return { status: 200, html: page };
    }
    if (pathname === "/state") return { status: 200, body: state() };
    return problem(404, "NOT_FOUND", "Page does not exist");
  }

  function state() {
    const { manifest, instanceToken, gameUrl } = options;
    return {
      game: `${manifest.name} ${manifest.version}`,
      status: session.status,
      outage: session.outage,
      secondsSinceHeartbeat: session.secondsSinceHeartbeat,
      players: session.players.map((player) => ({
        name: player.displayName,
        host: player.host,
        joined: session.hasJoined(player),
      })),
      nextLatePlayer: session.nextLatePlayerName,
      rounds: session.rounds,
      result: session.result,
      violations: session.violations,
      environment: options.check
        ? undefined
        : gameEnvironment({
            manifest,
            instanceToken,
            gameUrl,
            hubUrl: localHubUrl,
            sessionId: session.sessionId,
          }),
    };
  }

  const server = createServer((request, response) => {
    answer(request).then(
      (result) => {
        if (result === "NO_ANSWER") response.destroy();
        else send(response, result);
      },
      (error: unknown) => {
        console.error(error);
        response.destroy();
      },
    );
  });

  return {
    get session() {
      return session;
    },
    /** Whether anyone opened the page or the link of a player. */
    get visited() {
      return visited;
    },
    listen: (port: number) =>
      new Promise<number>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, () =>
          resolve((server.address() as AddressInfo).port),
        );
      }),
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        // Leaves a moment for the last answers, such as the report of a check.
        setTimeout(() => server.closeAllConnections(), 500).unref();
      }),
  };
}

async function finishCheck(
  finish: () => Promise<CheckReport>,
): Promise<Answer> {
  try {
    const { passed, text } = await finish();
    return { status: passed ? 200 : 422, text };
  } catch (error) {
    return { status: 500, text: `${String(error)}\n` };
  }
}

function redirect(location: string): Answer {
  return { status: 303, headers: { Location: location } };
}

const maxBodyBytes = 1024 * 1024;

/** Returns undefined for anything that is not JSON, which no schema allows. */
async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size <= maxBodyBytes) chunks.push(chunk);
  }
  const isJson = /^application\/json\s*(;|$)/i.test(
    request.headers["content-type"] ?? "",
  );
  if (!isJson || size > maxBodyBytes) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    return undefined;
  }
}

function send(response: ServerResponse, answer: Answer): void {
  const { status, body, html, text, headers } = answer;
  const [type, content] =
    html !== undefined
      ? ["text/html; charset=utf-8", html]
      : text !== undefined
        ? ["text/plain; charset=utf-8", text]
        : [
            status >= 400 ? "application/problem+json" : "application/json",
            body === undefined ? undefined : JSON.stringify(body),
          ];
  response.writeHead(status, {
    "Cache-Control": "no-store",
    ...headers,
    ...(content === undefined ? {} : { "Content-Type": type }),
  });
  response.end(content);
}
