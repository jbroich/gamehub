import type { LobbyDetails, LobbyMember } from "../api/hub";

/** A member who is there and not ready. The name also decides about the ID. */
export function createMember(
  displayName: string,
  changes: Partial<LobbyMember> = {},
): LobbyMember {
  return {
    userId: `id-of-${displayName}`,
    displayName,
    host: false,
    ready: false,
    you: false,
    connected: true,
    participation: "NONE",
    ...changes,
  };
}

/** The lobby of mia, who is logged in and the host, and of jonas. */
export function createLobbyDetails(
  changes: Partial<LobbyDetails> = {},
): LobbyDetails {
  return {
    id: "lobby-1",
    inviteCode: "ABCD2345",
    visibility: "PUBLIC",
    status: "OPEN",
    revision: 1,
    game: {
      slug: "quiz",
      name: "Quiz Battle",
      minPlayers: 2,
      maxPlayers: 8,
      hasImage: false,
      playable: true,
    },
    members: [
      createMember("mia", { host: true, ready: true, you: true }),
      createMember("jonas"),
    ],
    ...changes,
  };
}
