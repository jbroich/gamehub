import { useState, type ReactNode } from "react";

import {
  changeGame,
  findCatalogGames,
  type CatalogGame,
  type LobbyDetails,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { Dialog } from "../../ui/Dialog";
import { GameImage } from "../../ui/GameImage";
import { Icon } from "../../ui/Icon";
import { ErrorMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { GamePicker } from "../catalog/GamePicker";
import { lobbyTexts } from "./texts";

/** The game the lobby is about to play, and who is in it. */
export function ArenaHead({
  lobby,
  isHost,
  isInterrupted,
  onInvite,
  children,
}: {
  lobby: LobbyDetails;
  isHost: boolean;
  isInterrupted: boolean;
  onInvite: () => void;
  /** Next to the number of members. */
  children: ReactNode;
}) {
  const texts = useTexts(lobbyTexts);
  const [isChoosing, setIsChoosing] = useState(false);
  const [isChanged, setIsChanged] = useState(false);
  const { game, members, status, visibility } = lobby;
  const isPublic = visibility === "PUBLIC";
  const canChangeGame = isHost && status === "OPEN";
  return (
    <div className="stage-head arena-head">
      <div className="arena-game">
        <div className="arena-title">
          <h2>{game.name}</h2>
          {canChangeGame && (
            <button
              type="button"
              className="plain"
              title={texts.changeGame}
              aria-label={texts.changeGame}
              disabled={isInterrupted}
              onClick={() => {
                setIsChanged(false);
                setIsChoosing(true);
              }}
            >
              <Icon name="down" />
            </button>
          )}
        </div>
        <div className="arena-facts">
          <span>
            <Icon name="people" />{" "}
            <b>{texts.memberCount(members.length, game.maxPlayers)}</b>
          </span>
          <span>
            {!isPublic && <Icon name="lock" />}{" "}
            {isPublic ? texts.isPublic : texts.isPrivate}
          </span>
          {children}
        </div>
        <ChangeResult>{isChanged && texts.gameChanged}</ChangeResult>
        {isHost && status === "IN_GAME" && (
          <p className="muted">{texts.changeGameLater}</p>
        )}
      </div>
      <div className="arena-cover">
        <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
        <button
          type="button"
          className="pale"
          aria-label={texts.invite}
          onClick={onInvite}
        >
          <Icon name="addPerson" />
          <span className="button-label">{texts.invite}</span>
        </button>
      </div>
      {canChangeGame && isChoosing && (
        <GameDialog
          lobby={lobby}
          isInterrupted={isInterrupted}
          onChanged={() => {
            setIsChoosing(false);
            setIsChanged(true);
          }}
          onClose={() => setIsChoosing(false)}
        />
      )}
    </div>
  );
}

function GameDialog({
  lobby,
  isInterrupted,
  onChanged,
  onClose,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  const { loading, reload } = useLoading(findCatalogGames);
  return (
    <Dialog title={texts.changeGame} onClose={onClose}>
      <LoadedContent loading={loading} reload={reload}>
        {(games) => (
          <GameChoice
            lobbyId={lobby.id}
            otherGames={games.filter(({ slug }) => slug !== lobby.game.slug)}
            isInterrupted={isInterrupted}
            onChanged={onChanged}
          />
        )}
      </LoadedContent>
    </Dialog>
  );
}

function GameChoice({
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
      <GamePicker
        label={texts.chooseGame}
        games={otherGames}
        chosenSlug={chosenGame.slug}
        describedBy={error ? "game-hint game-error" : "game-hint"}
        onChoose={(slug) => {
          setWantedSlug(slug);
          clearError();
        }}
      />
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
