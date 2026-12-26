import type { components } from "./schema";

export type Profile = components["schemas"]["Profile"];
type Csrf = Profile["csrf"];

/** Where the browser goes to log in or register. */
export const loginUrl = "/oauth2/authorization/keycloak";

/** Keycloak asks for a confirmation there and then deletes the login. */
export const deleteLoginUrl = `${loginUrl}?action=delete-account`;

/** The hub refused. `code` is stable, see ARCHITECTURE.md 10. */
export class HubError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function callHub(
  method: string,
  path: string,
  csrf?: Csrf,
  body?: unknown,
): Promise<Response> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(csrf ? { [csrf.headerName]: csrf.token } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.ok) return response;
  const problem = (await response.json().catch(() => ({}))) as {
    code?: string;
  };
  throw new HubError(problem.code ?? `STATUS_${response.status}`);
}

/** Returns nothing if nobody is logged in. */
export async function getProfile(): Promise<Profile | undefined> {
  try {
    return (await (await callHub("GET", "/me")).json()) as Profile;
  } catch (error) {
    if (error instanceof HubError && error.code === "UNAUTHENTICATED") return;
    throw error;
  }
}

export async function changeDisplayName(
  csrf: Csrf,
  displayName: string,
): Promise<void> {
  const change: components["schemas"]["ProfileChange"] = { displayName };
  await callHub("PATCH", "/me", csrf, change);
}

export async function deleteProfile(csrf: Csrf): Promise<void> {
  await callHub("DELETE", "/me", csrf);
}

export async function logout(csrf: Csrf): Promise<void> {
  await callHub("POST", "/logout", csrf);
}
