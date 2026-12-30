import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

import type { Profile, Role } from "../api/hub";
import { App } from "../App";

type Answer = (body: unknown) => Response | Promise<Response>;

export function createProblem(
  status: number,
  code: string,
  errors?: { field: string; message: string }[],
): Response {
  return Response.json({ title: code, status, code, errors }, { status });
}

export const createEmptyAnswer = () => new Response(null, { status: 204 });

/**
 * Stands in for the hub. Knows one profile, everything else is decided by the
 * test: `hub.answers["GET /games"] = () => Response.json([])`.
 */
export function startHub({
  roles = ["PLAYER"],
  isLoggedIn = true,
}: { roles?: Role[]; isLoggedIn?: boolean } = {}) {
  const hub = {
    profile: isLoggedIn
      ? ({
          displayName: "mia",
          language: "EN",
          roles,
          csrf: { headerName: "X-CSRF-TOKEN", token: "csrf-1" },
        } as Profile)
      : undefined,
    /** Every call so far, for example `GET /games`. */
    calls: [] as string[],
    /** The content of every change, by its call. */
    bodies: {} as Record<string, unknown>,
    answers: { "GET /games": () => Response.json([]) } as Record<
      string,
      Answer
    >,
  };

  const standardAnswers: Record<string, Answer> = {
    "GET /me": () =>
      hub.profile
        ? Response.json(hub.profile)
        : createProblem(401, "UNAUTHENTICATED"),
    "PATCH /me": (change) => {
      hub.profile = { ...hub.profile, ...(change as object) } as Profile;
      return createEmptyAnswer();
    },
    "GET /me/online-visibility": () => Response.json({ visible: true }),
    "GET /lobbies": () => Response.json([]),
    "GET /me/lobby": () => createProblem(404, "NOT_IN_LOBBY"),
    "GET /me/shop": () => Response.json({ balance: 0, look: {}, items: [] }),
    "GET /leaderboard/me": () => Response.json({ hidden: false }),
    "DELETE /me": () => {
      hub.profile = undefined;
      return createEmptyAnswer();
    },
    "POST /logout": () => {
      hub.profile = undefined;
      return createEmptyAnswer();
    },
  };

  vi.stubGlobal("fetch", async (address: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const call = `${method} ${address.replace("/api/v1", "")}`;
    hub.calls.push(call);
    // These people have no login, so there is no token either.
    if (
      method !== "GET" &&
      !/^POST \/(invitations|password-resets)\//.test(call)
    ) {
      const token = new Headers(init?.headers).get("X-CSRF-TOKEN");
      if (token !== "csrf-1") return createProblem(403, "CSRF_TOKEN_INVALID");
    }
    const body: unknown =
      typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
    if (method !== "GET") hub.bodies[call] = body;
    const answer =
      hub.answers[call] ??
      standardAnswers[call] ??
      // For any players and lobbies: nobody bought anything or is online.
      (/^GET (\/looks\?|\/lobbies\/[^/]+\/callable-players$)/.test(call)
        ? () => Response.json([])
        : undefined) ??
      // For any game: nobody has played it yet.
      (/^GET \/leaderboard\?period=MONTH&gameSlug=/.test(call)
        ? () => Response.json({ games: [], entries: [] })
        : undefined);
    if (!answer) throw new Error(`The test has no answer for ${call}`);
    return answer(body);
  });
  return hub;
}

/**
 * Opens the hub like a browser at the given address.
 *
 * @param isStrict whether React runs every effect twice, like during development
 */
export function openPage(path: string, { isStrict = false } = {}) {
  window.history.replaceState(null, "", path);
  const leaveTo = vi.fn();
  const replacePage = vi.fn();
  const { unmount } = render(
    <App leaveTo={leaveTo} replacePage={replacePage} />,
    { reactStrictMode: isStrict },
  );
  return { leaveTo, replacePage, closePage: unmount };
}

export const getButton = (name: string) => screen.getByRole("button", { name });

export const findButton = (name: string) =>
  screen.findByRole("button", { name });

export function failToConnect(): never {
  throw new TypeError("Failed to fetch");
}
