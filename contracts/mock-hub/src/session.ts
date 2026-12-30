import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { describeRequestErrors } from "../../validation/game-api.ts";
import type { Manifest } from "./manifest.ts";

export type Rule =
  "NON_ROOT" | "HEALTH" | "TICKET" | "HEARTBEAT" | "RESULT" | "GAME_API";

export type SessionStatus = "RUNNING" | "COMPLETED" | "ABORTED" | "CANCELLED";

export interface Violation {
  rule: Rule;
  message: string;
}

export interface Answer {
  status: number;
  body?: unknown;
  html?: string;
  text?: string;
  headers?: Record<string, string>;
}

export interface Player {
  playerId: string;
  displayName: string;
  host: boolean;
}

interface PlayerResult {
  playerId: string;
  placement: number;
  score?: number;
  finished?: boolean;
  achievements?: string[];
}

type Result =
  | { outcome: "COMPLETED"; players: PlayerResult[] }
  | { outcome: "ENDED" }
  | { outcome: "ABORTED"; reason: string };

interface Ticket {
  player: Player;
  expiresAt: number;
  used: boolean;
  /** The game tried to redeem it, but the hub was not available. */
  lostInOutage: boolean;
}

/** How the Game API fails: no connection at all, or an answer with 503. */
export const outageModes = ["NONE", "UNREACHABLE", "UNAVAILABLE"] as const;
export type OutageMode = (typeof outageModes)[number];

const ticketValiditySeconds = 60;
const heartbeatIntervalSeconds = 15;
/** Generous, but still well before the hub aborts the session at 60 s. */
const longestHeartbeatGapSeconds = 30;
/** Every game that runs longer has sent at least one, even with some delay. */
const firstHeartbeatSeconds = 20;

/** The longest delay between attempts in the guide is 30 s. */
const resultRetrySeconds = 60;

const names = ["Mia", "Jonas", "Lena", "Ben", "Emma", "Noah", "Lea", "Finn"];

function createPlayer(index: number): Player {
  return {
    playerId: `p_${randomBytes(6).toString("base64url")}`,
    displayName: names[index] ?? `Player ${index + 1}`,
    host: index === 0,
  };
}

export function problem(
  status: number,
  code: string,
  title: string,
  detail?: string,
): Answer {
  return { status, body: { type: "about:blank", title, status, code, detail } };
}

function sessionEnded(): Answer {
  return problem(409, "SESSION_ENDED", "Session has already ended");
}

/** Brings equal results into the same form, so that they can be compared. */
function normalize(result: Result): Result {
  if (result.outcome !== "COMPLETED") return result;
  return { ...result, players: normalizePlayers(result.players) };
}

function normalizePlayers(players: PlayerResult[]): PlayerResult[] {
  return players
    .map(({ achievements = [], ...player }) => ({
      ...player,
      finished: player.finished ?? true,
      // No achievements are the same as an empty list.
      ...(achievements.length > 0
        ? { achievements: achievements.toSorted() }
        : {}),
    }))
    .toSorted((a, b) => (a.playerId < b.playerId ? -1 : 1));
}

export interface SessionOptions {
  manifest: Manifest;
  sessionId?: string;
  playerCount?: number;
  /** Refuse the first two attempts to submit a round or the result. */
  outageAtResult?: boolean;
  now: () => number;
}

/** One session of the simulated hub, including what the game did wrong. */
export class Session {
  readonly players: Player[];
  readonly sessionId: string;
  readonly #manifest: Manifest;
  readonly #endsAt: string;
  readonly #now: () => number;
  readonly #violations: Violation[] = [];
  readonly #tickets = new Map<string, Ticket>();
  readonly #joined = new Set<Player>();
  readonly #latePlayers = new Set<Player>();
  #status: SessionStatus = "RUNNING";
  #endedAt: number | undefined;
  #result: Result | undefined;
  readonly #rounds = new Map<number, PlayerResult[]>();
  /** When the game last tried to submit a round that got lost in an outage. */
  readonly #lostRounds = new Map<number, number>();
  /** The last attempt to submit a result that got lost in an outage. */
  #lostResult: { result: Result | undefined; at: number } | undefined;
  readonly #outagesAtResult: OutageMode[];
  outage: OutageMode = "NONE";
  #lastSignOfLife: number | undefined;
  #lastHeartbeat: number | undefined;
  #heartbeats = 0;
  #neverSentHeartbeat = false;
  #longestGapMs = 0;

  constructor(options: SessionOptions) {
    const { manifest, now } = options;
    const { minPlayers, maxPlayers } = manifest;
    const count = options.playerCount ?? minPlayers;
    if (!Number.isInteger(count) || count < minPlayers || count > maxPlayers) {
      throw new Error(`The game is for ${minPlayers} to ${maxPlayers} players`);
    }
    this.#manifest = manifest;
    this.#now = now;
    this.#outagesAtResult = options.outageAtResult
      ? ["UNREACHABLE", "UNAVAILABLE"]
      : [];
    this.sessionId = options.sessionId ?? randomUUID();
    this.#endsAt = new Date(
      now() + manifest.maxSessionDurationMinutes * 60_000,
    ).toISOString();
    this.players = Array.from({ length: count }, (_, i) => createPlayer(i));
  }

  /** Who could still come into the lobby and join the running game. */
  get nextLatePlayerName(): string | undefined {
    const { lateJoin, maxPlayers } = this.#manifest;
    const index = this.players.length;
    if (!lateJoin || this.ended || index >= maxPlayers) return undefined;
    return createPlayer(index).displayName;
  }

  /** Starts with 1. The first number that is free belongs to a late player. */
  findPlayer(number: number): Player | undefined {
    const index = number - 1;
    if (index === this.players.length && this.nextLatePlayerName) {
      const player = createPlayer(index);
      this.players.push(player);
      this.#latePlayers.add(player);
    }
    return this.players[index];
  }

  /** The hub only mentions late players once they have entered. */
  #isKnownToGame(player: Player): boolean {
    return !this.#latePlayers.has(player) || this.#joined.has(player);
  }

  describe(): Answer {
    return {
      status: 200,
      body: {
        sessionId: this.sessionId,
        gameId: this.#manifest.id,
        gameVersion: this.#manifest.version,
        endsAt: this.#endsAt,
        players: this.players.filter((player) => this.#isKnownToGame(player)),
      },
    };
  }

  get status(): SessionStatus {
    return this.#status;
  }

  get ended(): boolean {
    return this.#status !== "RUNNING";
  }

  /** From now on, heartbeats are expected. */
  instanceRuns(): void {
    this.#lastSignOfLife ??= this.#now();
  }

  heartbeat(): Answer {
    this.#longestGapMs = this.#gapMs();
    this.#lastSignOfLife = this.#now();
    this.#lastHeartbeat = this.#now();
    this.#heartbeats++;
    const action = this.ended ? "SHUTDOWN" : "CONTINUE";
    return { status: 200, body: { action } };
  }

  submitResult(body: unknown): Answer {
    const judged = this.#judgeResult(body);
    this.#lostResult = undefined;
    if ("answer" in judged) return judged.answer;
    this.#result = judged.result;
    this.#end(judged.result.outcome === "ABORTED" ? "ABORTED" : "COMPLETED");
    return { status: 200 };
  }

  /** The result of a round, after which the session goes on. */
  submitRound(round: number, body: unknown): Answer {
    this.#lostRounds.delete(round);
    const invalid = this.#checkRequest("PUT /rounds/{round}", "RESULT", body);
    if (invalid) return invalid;
    if (!Number.isInteger(round) || round < 1 || round > 1000) {
      this.violate("RESULT", `${round} is not the number of a round`);
      const detail = "round: must be a number from 1 to 1000";
      return problem(400, "REQUEST_INVALID", "Request is not valid", detail);
    }
    const players = normalizePlayers(
      (body as { players: PlayerResult[] }).players,
    );
    const stored = this.#rounds.get(round);
    if (stored) {
      if (isDeepStrictEqual(players, stored)) return { status: 200 };
      this.violate("RESULT", `Round ${round} was sent with another result`);
      const title = "A different result is already stored";
      return problem(409, "RESULT_CONFLICT", title);
    }
    if (this.ended) return sessionEnded();
    const mismatch = this.#findWrongPlayers(players);
    if (mismatch.length > 0) return this.#refusePlayers(mismatch);
    this.#findUnknownAchievements(players);
    this.#rounds.set(round, players);
    return { status: 200 };
  }

  loseRound(round: number): void {
    if (!this.ended && !this.#rounds.has(round)) {
      this.#lostRounds.set(round, this.#now());
    }
  }

  /** Mistakes are noted right away, because the game might not try again. */
  loseResult(body: unknown): void {
    if (this.ended) return;
    const judged = this.#judgeResult(body);
    const result = "result" in judged ? judged.result : undefined;
    this.#lostResult = { result, at: this.#now() };
  }

  /** How the hub fails for this call. */
  outageFor(operation: string): OutageMode {
    // Whichever comes first has to prove that the game tries again.
    const isResult =
      operation === "PUT /result" || operation.startsWith("PUT /rounds/");
    if (this.outage !== "NONE" || !isResult) return this.outage;
    return this.#outagesAtResult.shift() ?? "NONE";
  }

  #judgeResult(body: unknown): { answer: Answer } | { result: Result } {
    const invalid = this.#checkRequest("PUT /result", "RESULT", body);
    if (invalid) return { answer: invalid };
    const result = normalize(body as Result);
    if (this.#result) {
      if (isDeepStrictEqual(result, this.#result)) {
        return { answer: { status: 200 } };
      }
      this.violate("RESULT", "A different result was sent after the first one");
      const title = "A different result is already stored";
      return { answer: problem(409, "RESULT_CONFLICT", title) };
    }
    if (this.ended) return { answer: sessionEnded() };
    const lost = this.#lostResult?.result;
    if (lost && !isDeepStrictEqual(result, lost)) {
      // The real hub may have stored it before the connection was lost.
      this.violate("RESULT", "The result changed between two attempts");
    }
    const mismatch = this.#compareWithParticipants(result);
    if (mismatch.length > 0) return { answer: this.#refusePlayers(mismatch) };
    if (result.outcome === "COMPLETED") {
      this.#findUnknownAchievements(result.players);
    }
    return { result };
  }

  #refusePlayers(mismatch: string[]): Answer {
    return this.#refuseResult(`Players in the result: ${mismatch.join(", ")}`);
  }

  #refuseResult(detail: string): Answer {
    this.violate("RESULT", detail);
    const title = "Result does not match the participants";
    return problem(422, "RESULT_INVALID", title, detail);
  }

  /** The hub ignores them, so nobody would notice the typo. */
  #findUnknownAchievements(players: PlayerResult[]): void {
    const known = (this.#manifest.achievements ?? []).map(({ id }) => id);
    for (const id of players.flatMap((p) => p.achievements ?? [])) {
      if (!known.includes(id)) {
        this.violate("RESULT", `Achievement ${id} is not in the manifest`);
      }
    }
  }

  #compareWithParticipants(result: Result): string[] {
    if (result.outcome !== "COMPLETED") return [];
    const ids = result.players.map((player) => player.playerId);
    // Late players may enter while the game is submitting its result.
    const missing = this.players
      .filter((player) => !this.#latePlayers.has(player))
      .filter(({ playerId }) => !ids.includes(playerId))
      .map(({ displayName }) => `${displayName} is missing`);
    return [...this.#findWrongPlayers(result.players), ...missing];
  }

  #findWrongPlayers(players: PlayerResult[]): string[] {
    const ids = players.map((player) => player.playerId);
    return [
      ...ids
        .filter((id) => !this.players.some((p) => p.playerId === id))
        .map((id) => `${id} does not take part`),
      ...this.players
        .filter(
          ({ playerId }) => ids.indexOf(playerId) !== ids.lastIndexOf(playerId),
        )
        .map(({ displayName }) => `${displayName} appears more than once`),
    ];
  }

  /** The rounds so far with names instead of IDs. */
  get rounds(): unknown[] {
    return [...this.#rounds.entries()]
      .toSorted(([a], [b]) => a - b)
      .map(([round, players]) => ({ round, players: this.#name(players) }));
  }

  #name(players: PlayerResult[]) {
    return players
      .map(({ playerId, ...rest }) => ({
        name: this.players.find((p) => p.playerId === playerId)?.displayName,
        ...rest,
      }))
      .toSorted((a, b) => a.placement - b.placement);
  }

  /** The result with names instead of IDs, as the lobby would show it. */
  get result(): unknown {
    if (this.#result?.outcome !== "COMPLETED") return this.#result;
    return {
      outcome: "COMPLETED",
      players: this.#name(this.#result.players),
    };
  }

  get heartbeats(): number {
    return this.#heartbeats;
  }

  get longestGapSeconds(): number {
    return Math.round(this.#gapMs() / 1000);
  }

  /** Whether the game still has time to redeem a code or retry its result. */
  get awaitsGame(): boolean {
    if (this.ended) return false;
    return (
      this.#lostResult !== undefined ||
      this.#lostRounds.size > 0 ||
      this.#unusedTickets().some((t) => this.#now() <= t.expiresAt)
    );
  }

  get secondsSinceHeartbeat(): number | undefined {
    if (this.#lastHeartbeat === undefined) return undefined;
    return Math.round((this.#now() - this.#lastHeartbeat) / 1000);
  }

  /** What happens in the game when the host cancels the session in the lobby. */
  cancel(): void {
    this.#end("CANCELLED");
  }

  #end(status: SessionStatus): void {
    if (this.ended) return;
    this.#longestGapMs = this.#gapMs();
    this.#endedAt = this.#now();
    this.#lostResult = undefined;
    this.#status = status;
    const seconds = this.longestGapSeconds;
    if (this.#heartbeats === 0 && seconds > firstHeartbeatSeconds) {
      this.#neverSentHeartbeat = true;
    }
  }

  /** The longest time without a heartbeat, including the one still going on. */
  #gapMs(): number {
    if (this.ended || this.#lastSignOfLife === undefined) {
      return this.#longestGapMs;
    }
    return Math.max(this.#longestGapMs, this.#now() - this.#lastSignOfLife);
  }

  issueTicket(player: Player): string {
    const ticket = randomBytes(32).toString("base64url");
    const expiresAt = this.#now() + ticketValiditySeconds * 1000;
    this.#tickets.set(ticket, {
      player,
      expiresAt,
      used: false,
      lostInOutage: false,
    });
    return ticket;
  }

  redeem(body: unknown): Answer {
    const invalid = this.#checkRequest("POST /tickets/redeem", "TICKET", body);
    if (invalid) return invalid;
    if (this.ended) return sessionEnded();
    const ticket = this.#tickets.get((body as { ticket: string }).ticket);
    if (!ticket || ticket.used || this.#now() > ticket.expiresAt) {
      if (ticket?.used) {
        const { displayName } = ticket.player;
        this.violate("TICKET", `A code of ${displayName} was redeemed twice`);
      } else if (ticket) {
        this.#violateExpired(ticket);
      }
      return problem(422, "TICKET_INVALID", "One-time code is not valid");
    }
    ticket.used = true;
    this.#joined.add(ticket.player);
    return { status: 200, body: ticket.player };
  }

  loseRedemption(body: unknown): void {
    if (this.#checkRequest("POST /tickets/redeem", "TICKET", body)) return;
    const ticket = this.#tickets.get((body as { ticket: string }).ticket);
    if (ticket) ticket.lostInOutage = true;
  }

  hasJoined(player: Player): boolean {
    return this.#joined.has(player);
  }

  #violateExpired({ player, lostInOutage }: Ticket): void {
    if (lostInOutage) return;
    this.violate(
      "TICKET",
      `A code of ${player.displayName} was not redeemed within ${ticketValiditySeconds} s`,
    );
  }

  /** Codes nobody redeemed although the player has no newer one. */
  #unusedTickets(): Ticket[] {
    const latest = new Map<Player, Ticket>();
    for (const ticket of this.#tickets.values()) {
      latest.set(ticket.player, ticket);
    }
    return [...latest.values()].filter((ticket) => !ticket.used);
  }

  #checkRequest(
    operation: string,
    rule: Rule,
    body: unknown,
  ): Answer | undefined {
    const errors =
      body === undefined
        ? ["expected JSON with Content-Type application/json"]
        : describeRequestErrors(operation, body);
    if (errors.length === 0) return undefined;
    const detail = errors.join(", ");
    this.violate(rule, `${operation} was not valid: ${detail}`);
    return problem(400, "REQUEST_INVALID", "Request is not valid", detail);
  }

  violate(rule: Rule, message: string): void {
    // A game that repeats a mistake would otherwise hide all others.
    if (!this.#violations.some((v) => v.message === message)) {
      this.#violations.push({ rule, message });
    }
  }

  get violations(): Violation[] {
    for (const ticket of this.#unusedTickets()) {
      if ((this.#endedAt ?? this.#now()) > ticket.expiresAt) {
        this.#violateExpired(ticket);
      }
    }
    if (
      this.#lostResult &&
      this.#now() > this.#lostResult.at + resultRetrySeconds * 1000
    ) {
      this.violate(
        "RESULT",
        `Not submitted again within ${resultRetrySeconds} s after an outage of the hub`,
      );
    }
    for (const [round, lostAt] of this.#lostRounds) {
      if (this.#now() > lostAt + resultRetrySeconds * 1000) {
        this.violate(
          "RESULT",
          `Round ${round} was not submitted again within ${resultRetrySeconds} s after an outage of the hub`,
        );
      }
    }
    const gapSeconds = this.longestGapSeconds;
    const tooLong = gapSeconds > longestHeartbeatGapSeconds;
    if (!tooLong && !this.#neverSentHeartbeat) return [...this.#violations];
    // Not stored, because the gap may still grow.
    const message = `No heartbeat for ${gapSeconds} s, expected one every ${heartbeatIntervalSeconds} s`;
    return [...this.#violations, { rule: "HEARTBEAT", message }];
  }
}
