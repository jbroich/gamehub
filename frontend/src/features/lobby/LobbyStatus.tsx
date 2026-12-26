import type { LobbyDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { lobbyTexts } from "./texts";

/** Says in one sentence what the lobby is waiting for. */
export function LobbyStatus({ lobby }: { lobby: LobbyDetails }) {
  const texts = useTexts(lobbyTexts);
  const { game, members, status } = lobby;

  function describeStatus(): string {
    if (status === "IN_GAME") return texts.inGame;
    if (!game.playable) return texts.notPlayable;
    if (members.length < game.minPlayers) {
      return texts.tooFew(game.minPlayers - members.length);
    }
    // A new version of the game may allow fewer players than before.
    if (members.length > game.maxPlayers) return texts.tooMany(game.maxPlayers);
    return members.every((member) => member.ready)
      ? texts.everyoneReady
      : texts.notEveryoneReady;
  }

  return (
    <p role="status" className={game.playable ? "" : "waiting"}>
      {describeStatus()}
    </p>
  );
}
