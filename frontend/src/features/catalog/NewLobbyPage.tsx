import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { createLobby, findCatalogGames, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { Icon } from "../../ui/Icon";
import { StageBar } from "../../ui/StageBar";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { LobbyEntryDialog } from "../lobby/LobbyEntryDialog";
import { lobbyTexts } from "../lobby/texts";
import { useLobbyEntry } from "../lobby/useLobbyEntry";
import { useOwnLook } from "../shop/OwnLookProvider";
import { createPictureUrl } from "../shop/PlayerLook";
import "./catalog.css";
import { GamePicker } from "./GamePicker";
import { catalogTexts } from "./texts";

/** Everything the hub has to know before a lobby opens. */
export function NewLobbyPage() {
  const texts = useTexts(catalogTexts);
  const { loading, reload } = useLoading(findCatalogGames);
  const [params] = useSearchParams();
  const [chosenSlug, setChosenSlug] = useState(params.get("game"));
  const games = loading.state === "LOADED" ? loading.content : [];
  const chosenGame = games.find(({ slug }) => slug === chosenSlug) ?? games[0];
  return (
    <>
      <Banner game={chosenGame} />
      <RequireLogin>
        {() => (
          <LoadedContent loading={loading} reload={reload}>
            {() =>
              chosenGame ? (
                <LobbyOptions
                  games={games}
                  chosenGame={chosenGame}
                  onChoose={setChosenSlug}
                />
              ) : (
                <EmptyMessage>
                  <p>{texts.empty}</p>
                </EmptyMessage>
              )
            }
          </LoadedContent>
        )}
      </RequireLogin>
    </>
  );
}

function Banner({ game }: { game: CatalogGame | undefined }) {
  const texts = useTexts(catalogTexts);
  const { ownLook } = useOwnLook();
  return (
    <div className="lobby-banner">
      <img className="vista" src="/arcade-city.svg" alt="" />
      <Link className="button" to="/" aria-label={texts.allGames}>
        <Icon name="back" />
      </Link>
      <div>
        <h1>{texts.newLobby}</h1>
        <p>
          {game ? `${game.name} · ${texts.roomFor(game.maxPlayers)}` : "\u00a0"}
        </p>
      </div>
      <img
        className="lobby-host"
        src={createPictureUrl(ownLook.picture)}
        alt=""
      />
    </div>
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
  const lobbyEntry = useLobbyEntry((csrf, mayLeaveCurrentLobby) =>
    createLobby(csrf, chosenGame.slug, mayLeaveCurrentLobby, isPrivate),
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
