import { useRef } from "react";

import {
  findPublicLobbies,
  joinLobbyWithoutCode,
  type Look,
  type PublicLobby,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { PlayerName, PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { LobbyEntryDialog } from "./LobbyEntryDialog";
import { lobbyTexts } from "./texts";
import { useLobbyEntry } from "./useLobbyEntry";
import { usePolling } from "../../ui/usePolling";

/** Where players can join right away. Nothing if nobody is waiting. */
export function PublicLobbies({
  onJoined,
}: {
  /** Reloads the lobby when joining from the lobby page itself. */
  onJoined?: () => Promise<void>;
}) {
  const { content = [], refresh } = usePolling(findPublicLobbies);
  return (
    <PublicLobbyList
      // The greeting on the start page already leads to the own one.
      lobbies={content.filter(({ yours }) => !yours)}
      refresh={refresh}
      onJoined={onJoined}
    />
  );
}

/** For whoever has asked the hub for the lobbies already. */
export function PublicLobbyList({
  lobbies,
  refresh,
  onJoined,
}: {
  lobbies: PublicLobby[];
  refresh: () => Promise<void>;
  onJoined?: (() => Promise<void>) | undefined;
}) {
  const texts = useTexts(lobbyTexts);
  const looks = useLooks(
    lobbies.flatMap(({ members }) => members.map(({ userId }) => userId)),
  );
  const lobbyId = useRef("");
  const entry = useLobbyEntry(
    async (csrf, mayLeaveCurrentLobby) => {
      try {
        await joinLobbyWithoutCode(csrf, lobbyId.current, mayLeaveCurrentLobby);
      } catch (error) {
        // It may be full or gone by now, and the list should say so as well.
        void refresh();
        throw error;
      }
    },
    { onJoined },
  );

  function join(chosenLobbyId: string) {
    lobbyId.current = chosenLobbyId;
    void entry.enter();
  }

  return (
    <>
      <LobbyEntryDialog title={texts.join} lobbyEntry={entry} />
      {lobbies.length > 0 && (
        <section className="public-lobbies">
          <h2>{texts.publicLobbies}</h2>
          <ul>
            {lobbies.map((lobby) => (
              <PublicLobbyCard
                key={lobby.id}
                lobby={lobby}
                looks={looks}
                isDisabled={entry.isRunning || entry.isAsking}
                onJoin={() => join(lobby.id)}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function PublicLobbyCard({
  lobby,
  looks,
  isDisabled,
  onJoin,
}: {
  lobby: PublicLobby;
  looks: Record<string, Look>;
  isDisabled: boolean;
  onJoin: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  const { game, members, status } = lobby;
  const host = members.find((member) => member.host);
  const isFull = members.length >= game.maxPlayers;
  return (
    <li className="panel">
      <div className="pictures">
        {members.map(({ userId }) => (
          <PlayerPicture key={userId} look={looks[userId]} />
        ))}
      </div>
      <div>
        <h3>{game.name}</h3>
        <p>
          {members.map(({ userId, displayName }, index) => (
            <span key={userId}>
              {index > 0 && ", "}
              <PlayerName name={displayName} look={looks[userId]} />
            </span>
          ))}
        </p>
        <p className="muted">
          {texts.playerCount(members.length, game.maxPlayers)}
          {status === "IN_GAME" && ` · ${texts.alreadyPlaying}`}
        </p>
      </div>
      {isFull ? (
        <span className="badge">{texts.full}</span>
      ) : (
        <button
          type="button"
          className="primary"
          disabled={isDisabled}
          aria-label={texts.joinName(host?.displayName ?? game.name)}
          onClick={onJoin}
        >
          {texts.joinPublic}
        </button>
      )}
    </li>
  );
}
