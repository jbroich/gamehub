import type { LobbyDetails } from "../../api/hub";
import type { lobbyTexts } from "./texts";

/** The hub checks it again, because somebody may change their mind just now. */
export function isReadyToStart({ game, members, status }: LobbyDetails) {
  return (
    status === "OPEN" &&
    game.playable &&
    members.length >= game.minPlayers &&
    members.length <= game.maxPlayers &&
    members.every((member) => member.ready)
  );
}

/** Says what the lobby is waiting for. */
export function describeLobbyStatus(
  lobby: LobbyDetails,
  { status: texts }: (typeof lobbyTexts)["EN"],
): { headline: string; details: string } {
  const { game, members, status } = lobby;
  const isHost = members.some((member) => member.you && member.host);
  if (status === "IN_GAME") return texts.inGame;
  if (!game.playable) return texts.notPlayable;
  if (members.length < game.minPlayers) {
    return texts.tooFew(game.minPlayers - members.length);
  }
  // A new version of the game may allow fewer players than before.
  if (members.length > game.maxPlayers) return texts.tooMany(game.maxPlayers);
  if (!isReadyToStart(lobby)) return texts.notEveryoneReady;
  return isHost ? texts.everyoneReadyForHost : texts.everyoneReady;
}
