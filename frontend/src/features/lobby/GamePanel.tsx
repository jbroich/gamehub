import { useState } from "react";

import {
  changeGame,
  findCatalogGames,
  type CatalogGame,
  type LobbyDetails,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { GameImage } from "../../ui/GameImage";
import { ErrorMessage, LoadedContent } from "../../ui/states";
import { commonTexts } from "../../ui/texts";
import { useLoading } from "../../ui/useLoading";
import { catalogTexts } from "../catalog/texts";
import { lobbyTexts } from "./texts";

/** The game the lobby is about to play. */
export function GamePanel({
  lobby,
  isHost,
  isInterrupted,
}: {
  lobby: LobbyDetails;
  isHost: boolean;
  isInterrupted: boolean;
}) {
  const texts = useTexts(lobbyTexts);
  const catalog = useTexts(catalogTexts);
  const { game } = lobby;
  return (
    <section className="panel">
      <h2>{texts.game}</h2>
      <GameImage
        // An image that could not be loaded must not stay for the next game.
        key={game.slug}
        slug={game.slug}
        name={game.name}
        hasImage={game.hasImage}
      />
      <h3>{game.name}</h3>
      <p className="muted">
        {catalog.players(game.minPlayers, game.maxPlayers)}
      </p>
      {isHost && <GameChange lobby={lobby} isInterrupted={isInterrupted} />}
    </section>
  );
}

function GameChange({
  lobby,
  isInterrupted,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
}) {
  const texts = useTexts(lobbyTexts);
  const [isChoosing, setIsChoosing] = useState(false);
  const [isChanged, setIsChanged] = useState(false);

  if (lobby.status === "IN_GAME") {
    return <p className="muted">{texts.changeGameLater}</p>;
  }
  if (isChoosing) {
    return (
      <GameChoice
        lobby={lobby}
        isInterrupted={isInterrupted}
        onChanged={() => {
          setIsChoosing(false);
          setIsChanged(true);
        }}
        onCancel={() => setIsChoosing(false)}
      />
    );
  }
  return (
    <>
      <ChangeResult>{isChanged && texts.gameChanged}</ChangeResult>
      <button
        type="button"
        disabled={isInterrupted}
        onClick={() => {
          setIsChanged(false);
          setIsChoosing(true);
        }}
      >
        {texts.changeGame}
      </button>
    </>
  );
}

function GameChoice({
  lobby,
  isInterrupted,
  onChanged,
  onCancel,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
  onChanged: () => void;
  onCancel: () => void;
}) {
  const common = useTexts(commonTexts);
  const { loading, reload } = useLoading(findCatalogGames);
  return (
    <>
      <LoadedContent loading={loading} reload={reload}>
        {(games) => (
          <GameChoiceForm
            lobbyId={lobby.id}
            otherGames={games.filter(({ slug }) => slug !== lobby.game.slug)}
            isInterrupted={isInterrupted}
            onChanged={onChanged}
          />
        )}
      </LoadedContent>
      <button type="button" onClick={onCancel}>
        {common.cancel}
      </button>
    </>
  );
}

function GameChoiceForm({
  lobbyId,
  otherGames,
  isInterrupted,
  onChanged,
}: {
  lobbyId: string;
  otherGames: CatalogGame[];
  isInterrupted: boolean;
  onChanged: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  const catalog = useTexts(catalogTexts);
  const { isRunning, error, run, clearError } = useAction();
  const [wantedSlug, setWantedSlug] = useState<string>();
  // The lobby may have got the wanted game in the meantime, which is then no
  // longer among the others.
  const chosenGame =
    otherGames.find(({ slug }) => slug === wantedSlug) ?? otherGames[0];

  if (!chosenGame) return <p>{texts.noOtherGame}</p>;

  async function change(gameSlug: string) {
    if (await run((csrf) => changeGame(csrf, lobbyId, gameSlug))) onChanged();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void change(chosenGame.slug);
      }}
    >
      <label htmlFor="new-game">{texts.chooseGame}</label>
      <select
        id="new-game"
        autoFocus
        value={chosenGame.slug}
        aria-invalid={error !== undefined}
        aria-describedby={error ? "game-hint game-error" : "game-hint"}
        onChange={(event) => {
          setWantedSlug(event.target.value);
          clearError();
        }}
      >
        {otherGames.map((game) => (
          <option key={game.slug} value={game.slug}>
            {game.name} ({catalog.players(game.minPlayers, game.maxPlayers)})
          </option>
        ))}
      </select>
      <p id="game-hint" className="muted">
        {texts.changeGameHint}
      </p>
      {error && <ErrorMessage id="game-error" error={error} />}
      <button type="submit" disabled={isRunning || isInterrupted}>
        {texts.changeGame}
      </button>
    </form>
  );
}
