import { useState } from "react";

import { createLobby, findCatalogGames, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { StageBar } from "../../ui/StageBar";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import "../catalog/catalog.css";
import { GamePicker } from "../catalog/GamePicker";
import { catalogTexts } from "../catalog/texts";
import { LobbyEntryDialog } from "./LobbyEntryDialog";
import { lobbyTexts } from "./texts";
import { useLobbyEntry } from "./useLobbyEntry";

/** Everything the hub has to know before a lobby opens. */
export function LobbyCreation() {
  const texts = useTexts(catalogTexts);
  const { loading, reload } = useLoading(findCatalogGames);
  const [chosenSlug, setChosenSlug] = useState<string>();
  return (
    <LoadedContent loading={loading} reload={reload}>
      {(games) => {
        const chosenGame =
          games.find(({ slug }) => slug === chosenSlug) ?? games[0];
        return chosenGame ? (
          <LobbyOptions
            games={games}
            chosenGame={chosenGame}
            onChoose={setChosenSlug}
          />
        ) : (
          <EmptyMessage>
            <p>{texts.empty}</p>
          </EmptyMessage>
        );
      }}
    </LoadedContent>
  );
}

function LobbyOptions({
  games,
  chosenGame,
  onChoose,
}: {
  games: CatalogGame[];
  chosenGame: CatalogGame;
  onChoose: (slug: string) => void;
}) {
  const texts = useTexts(catalogTexts);
  const lobby = useTexts(lobbyTexts);
  const [isPrivate, setIsPrivate] = useState(false);
  const lobbyEntry = useLobbyEntry(
    (csrf, mayLeaveCurrentLobby) =>
      createLobby(csrf, chosenGame.slug, mayLeaveCurrentLobby, isPrivate),
    { isNewLobby: true },
  );
  return (
    <>
      <LobbyEntryDialog title={lobby.create} lobbyEntry={lobbyEntry} />
      <div className="lobby-options">
        <GamePicker
          label={texts.pickGame}
          games={games}
          chosenSlug={chosenGame.slug}
          onChoose={onChoose}
        />
        <div>
          <h2 id="who-may-join">{texts.whoMayJoin}</h2>
          <div
            className="doors"
            role="group"
            aria-labelledby="who-may-join"
            aria-describedby="who-may-join-hint"
          >
            <button
              type="button"
              aria-pressed={!isPrivate}
              onClick={() => setIsPrivate(false)}
            >
              <Icon name="globe" />
              {texts.openLobby}
            </button>
            <button
              type="button"
              aria-pressed={isPrivate}
              onClick={() => setIsPrivate(true)}
            >
              <Icon name="lock" />
              {texts.privateLobby}
            </button>
          </div>
          <p id="who-may-join-hint" className="muted">
            {isPrivate ? texts.privateLobbyHint : texts.openLobbyHint}
          </p>
          <h2>{texts.friends}</h2>
          <p className="muted">{texts.friendsHint}</p>
        </div>
      </div>
      <div className="launch">
        <StageBar
          message={
            <>
              <strong>{chosenGame.name}</strong>
              <p>
                {texts.players(chosenGame.minPlayers, chosenGame.maxPlayers)} ·{" "}
                {isPrivate ? texts.privateLobby : texts.openLobby}
              </p>
            </>
          }
        >
          <button
            type="button"
            className="primary"
            disabled={lobbyEntry.isRunning || lobbyEntry.isAsking}
            onClick={() => void lobbyEntry.enter()}
          >
            {lobby.create}
            <Icon name="arrow" />
          </button>
        </StageBar>
      </div>
    </>
  );
}
