import type { GameDetails, VersionDetails } from "../api/hub";

/** A submitted version, like the hub describes it to developers and admins. */
export function createVersion(
  changes: Partial<VersionDetails> = {},
): VersionDetails {
  const version = changes.version ?? "1.0.0";
  return {
    id: `id-of-${version}`,
    version,
    name: "Quiz Battle",
    status: "SUBMITTED",
    imageReference: `ghcr.io/mia/quiz:${version}`,
    imageDigest: `sha256:${"0123456789abcdef".repeat(4)}`,
    hasPrivateImage: false,
    minPlayers: 2,
    maxPlayers: 8,
    port: 8080,
    healthEndpoint: "/health",
    cpuMillis: 250,
    memoryMib: 256,
    maxDurationMinutes: 120,
    lateJoin: false,
    achievements: [],
    submittedAt: "2026-03-05T12:00:00Z",
    reviewNote: "",
    ...changes,
  };
}

/** A new game without any version. */
export function createGameDetails(
  changes: Partial<GameDetails> = {},
): GameDetails {
  return {
    slug: "quiz",
    description: "Who knows more?",
    developerName: "mia",
    hasImage: false,
    status: "ACTIVE",
    activeVersion: "",
    automaticUpdates: false,
    versions: [],
    ...changes,
  };
}
