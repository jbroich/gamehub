import { useState } from "react";

import {
  changeReady,
  joinGame,
  startGame,
  type LobbyDetails,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { focusOnce } from "../../ui/Confirmation";
import { Icon } from "../../ui/Icon";
import { StageBar } from "../../ui/StageBar";
import { ErrorMessage } from "../../ui/states";
import { CancelGame } from "./CancelGame";
import { describeLobbyStatus, isReadyToStart } from "./lobbyStatus";
import { playTexts } from "./playTexts";
import { lobbyTexts } from "./texts";
import type { GameEntry } from "./useGameEntry";

/** Says what the lobby is waiting for, and lets the player get on with it. */
export function ArenaBar({
  lobby,
  isInterrupted,
  gameEntry,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
  gameEntry: GameEntry;
}) {
  const [startedByYou, setStartedByYou] = useState(false);
  if (
    lobby.session?.status === "STARTING" ||
    lobby.session?.status === "RUNNING"
  ) {
    return (
      <PlayingBar
        lobby={lobby}
        session={lobby.session}
        isInterrupted={isInterrupted}
        gameEntry={gameEntry}
        startedByYou={startedByYou}
      />
    );
  }
  return (
    <WaitingBar
      lobby={lobby}
      isInterrupted={isInterrupted}
      onStart={() => setStartedByYou(false)}
      onStarted={() => setStartedByYou(true)}
    />
  );
}

/** The game is starting or running. */
function PlayingBar({
  lobby,
  session,
  isInterrupted,
  gameEntry,
  startedByYou,
}: {
  lobby: LobbyDetails;
  session: NonNullable<LobbyDetails["session"]>;
  isInterrupted: boolean;
  gameEntry: GameEntry;
  startedByYou: boolean;
}) {
  const texts = useTexts(playTexts);
  const you = lobby.members.find((member) => member.you);
  const isTakingPart = you !== undefined && you.participation !== "NONE";
  const isStarting = session.status === "STARTING";
  const { canEnter, isEntering, error, enter } = gameEntry;
  const joining = useAction();
  const canJoin = you !== undefined && !isTakingPart && session.joinable;

  function describeDetails(): string | undefined {
    if (canJoin) return texts.joinable;
    if (!isTakingPart) return isStarting ? undefined : texts.runningWithoutYou;
    if (isStarting) return texts.starting;
    return isEntering ? texts.entering : undefined;
  }

  return (
    <StageBar
      icon="pad"
      message={
        <>
          {/* The button to start is gone, so the focus continues here. */}
          <strong
            key={session.status}
            tabIndex={-1}
            ref={isStarting && startedByYou ? focusOnce : undefined}
          >
            {isStarting ? texts.started : texts.running}
          </strong>
          {describeDetails() && <p>{describeDetails()}</p>}
          {error && <ErrorMessage error={error} />}
          {joining.error && <ErrorMessage error={joining.error} />}
        </>
      }
    >
      {you?.host && (
        <CancelGame
          // A question about the start is over once the game is running.
          key={session.status}
          session={session}
          isInterrupted={isInterrupted}
        />
      )}
      {canJoin && (
        <button
          type="button"
          className="primary"
          disabled={joining.isRunning || isInterrupted}
          // Afterwards, they get into the game like everyone else.
          onClick={() => void joining.run((csrf) => joinGame(csrf, lobby.id))}
        >
          {texts.join}
        </button>
      )}
      {canEnter && (
        <button
          type="button"
          className="primary"
          disabled={isEntering || isInterrupted}
          onClick={enter}
        >
          {you?.participation === "ENTERED" ? texts.enterAgain : texts.enter}
        </button>
      )}
    </StageBar>
  );
}

/** The next game has not started yet. */
function WaitingBar({
  lobby,
  isInterrupted,
  onStart,
  onStarted,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
  onStart: () => void;
  onStarted: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  const { isRunning, error, run } = useAction();
  const you = lobby.members.find((member) => member.you);
  const status = describeLobbyStatus(lobby, texts);

  async function start() {
    onStart();
    if (await run((csrf) => startGame(csrf, lobby.id))) onStarted();
  }

  return (
    <StageBar
      id="lobby-status"
      icon={isReadyToStart(lobby) ? "check" : "people"}
      message={
        <>
          <strong>{status.headline}</strong>
          <p>{status.details}</p>
        </>
      }
    >
      <ChangeResult error={error} />
      {you?.host && lobby.status === "OPEN" && (
        <StartButton
          isDisabled={isRunning || isInterrupted || !isReadyToStart(lobby)}
          onStart={() => void start()}
        />
      )}
      {you && !you.host && (
        <button
          type="button"
          className={you.ready ? "pale" : "primary"}
          // Not while it is running: the button would lose the focus, and
          // sending the same twice does no harm.
          disabled={isInterrupted}
          onClick={() =>
            void run((csrf) => changeReady(csrf, lobby.id, !you.ready))
          }
        >
          {you.ready ? texts.getUnready : texts.getReady}
        </button>
      )}
    </StageBar>
  );
}

function StartButton({
  isDisabled,
  onStart,
}: {
  isDisabled: boolean;
  onStart: () => void;
}) {
  const texts = useTexts(playTexts);
  return (
    <button
      type="button"
      className="primary"
      aria-describedby="lobby-status"
      disabled={isDisabled}
      onClick={onStart}
    >
      {texts.start}
      <Icon name="go" />
    </button>
  );
}
