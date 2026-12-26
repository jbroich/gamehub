import type { Manifest } from "./manifest.ts";

/** Addresses of the mock hub on the machine of the developer. */
export const localHubUrl = "http://localhost:8081";

/** Everything a game receives at startup, see GAME_CONTRACT.md. */
export function gameEnvironment(values: {
  manifest: Manifest;
  hubUrl: string;
  instanceToken: string;
  sessionId: string;
  gameUrl: string;
}): Record<string, string> {
  return {
    PORT: `${values.manifest.port}`,
    GAMEHUB_API_URL: `${values.hubUrl}/game-api/v1`,
    GAMEHUB_INSTANCE_TOKEN: values.instanceToken,
    GAMEHUB_SESSION_ID: values.sessionId,
    GAMEHUB_PUBLIC_URL: values.gameUrl,
    GAMEHUB_RETURN_URL: `${localHubUrl}/`,
  };
}
