import type { components } from "./schema";

type Schemas = components["schemas"];

export type Profile = Schemas["Profile"];
export type Role = Profile["roles"][number];
export type Language = NonNullable<Profile["language"]>;
export type Csrf = Schemas["Csrf"];
export type CatalogGame = Schemas["CatalogGame"];
export type GameDetails = Schemas["GameDetails"];
export type GameStatus = GameDetails["status"];
export type VersionDetails = Schemas["VersionDetails"];
export type ReviewedVersion = Schemas["ReviewedVersion"];

/** Where the browser goes to log in or register. */
export function createLoginUrl(language: Language): string {
  return `/oauth2/authorization/keycloak?language=${language.toLowerCase()}`;
}

/** Keycloak asks for a confirmation there and then deletes the login. */
export function createDeleteLoginUrl(language: Language): string {
  return `${createLoginUrl(language)}&action=delete-account`;
}

export function createImageUrl(slug: string): string {
  return `/api/v1/games/${encodeURIComponent(slug)}/image`;
}

export interface InvalidField {
  field: string;
  message: string;
}

/** The hub refused. `code` is stable, see ARCHITECTURE.md 10. */
export class HubError extends Error {
  constructor(
    readonly code: string,
    /** Everything that is wrong with the request, if the hub says so. */
    readonly invalidFields: InvalidField[] = [],
  ) {
    super(code);
  }
}

async function callHub(
  method: string,
  path: string,
  csrf?: Csrf,
  body?: unknown,
): Promise<Response> {
  const isFile = body instanceof Blob;
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(csrf ? { [csrf.headerName]: csrf.token } : {}),
      ...(body === undefined || isFile
        ? {}
        : { "Content-Type": "application/json" }),
    },
    ...(body === undefined
      ? {}
      : { body: isFile ? body : JSON.stringify(body) }),
  });
  if (response.ok) return response;
  const problem = (await response.json().catch(() => ({}))) as {
    code?: string;
    errors?: InvalidField[];
  };
  throw new HubError(
    problem.code ?? `STATUS_${response.status}`,
    problem.errors,
  );
}

async function readFromHub<Content>(path: string): Promise<Content> {
  return (await (await callHub("GET", path)).json()) as Content;
}

const createGamePath = (slug: string) =>
  `/developer/games/${encodeURIComponent(slug)}`;

/** Returns nothing if nobody is logged in. */
export async function getProfile(): Promise<Profile | undefined> {
  try {
    return await readFromHub<Profile>("/me");
  } catch (error) {
    if (error instanceof HubError && error.code === "UNAUTHENTICATED") return;
    throw error;
  }
}

/** Whatever is missing stays as it is. */
export async function changeProfile(
  csrf: Csrf,
  change: Schemas["ProfileChange"],
): Promise<void> {
  await callHub("PATCH", "/me", csrf, change);
}

export async function deleteProfile(csrf: Csrf): Promise<void> {
  await callHub("DELETE", "/me", csrf);
}

export async function logout(csrf: Csrf): Promise<void> {
  await callHub("POST", "/logout", csrf);
}

export function findCatalogGames(): Promise<CatalogGame[]> {
  return readFromHub("/games");
}

export function getCatalogGame(slug: string): Promise<CatalogGame> {
  return readFromHub(`/games/${encodeURIComponent(slug)}`);
}

export function findOwnGames(): Promise<GameDetails[]> {
  return readFromHub("/developer/games");
}

export async function createGame(
  csrf: Csrf,
  game: Schemas["GameCreation"],
): Promise<void> {
  await callHub("POST", "/developer/games", csrf, game);
}

export async function changeDescription(
  csrf: Csrf,
  slug: string,
  description: string,
): Promise<void> {
  const change: Schemas["GameChange"] = { description };
  await callHub("PATCH", createGamePath(slug), csrf, change);
}

export async function changeImage(
  csrf: Csrf,
  slug: string,
  image: Blob,
): Promise<void> {
  await callHub("PUT", `${createGamePath(slug)}/image`, csrf, image);
}

/** @param manifest what the developer entered, the hub checks it */
export async function submitVersion(
  csrf: Csrf,
  slug: string,
  manifest: unknown,
): Promise<void> {
  await callHub("POST", `${createGamePath(slug)}/versions`, csrf, manifest);
}

export async function withdrawOwnVersion(
  csrf: Csrf,
  slug: string,
  version: string,
): Promise<void> {
  const path = `${createGamePath(slug)}/versions/${encodeURIComponent(version)}/withdraw`;
  await callHub("POST", path, csrf);
}

export function findSubmittedVersions(): Promise<ReviewedVersion[]> {
  return readFromHub("/admin/versions?status=SUBMITTED");
}

export function findAllGames(): Promise<GameDetails[]> {
  return readFromHub("/admin/games");
}

export async function approveVersion(
  csrf: Csrf,
  versionId: string,
): Promise<void> {
  await callHub("POST", `/admin/versions/${versionId}/approve`, csrf);
}

export async function rejectVersion(
  csrf: Csrf,
  versionId: string,
  reason: string,
): Promise<void> {
  const rejection: Schemas["Rejection"] = { reason };
  await callHub("POST", `/admin/versions/${versionId}/reject`, csrf, rejection);
}

export async function withdrawVersion(
  csrf: Csrf,
  versionId: string,
): Promise<void> {
  await callHub("POST", `/admin/versions/${versionId}/withdraw`, csrf);
}

export async function changeGameStatus(
  csrf: Csrf,
  slug: string,
  status: GameStatus,
): Promise<void> {
  const change: Schemas["GameStatusChange"] = { status };
  const path = `/admin/games/${encodeURIComponent(slug)}/status`;
  await callHub("PUT", path, csrf, change);
}
