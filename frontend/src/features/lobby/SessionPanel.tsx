import { Link } from "react-router";
import type { LobbyDetails, SessionDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { ErrorMessage } from "../../ui/states";
import { SessionReward } from "../achievements/SessionReward";
import { CancelGame } from "./CancelGame";
import { playTexts } from "./playTexts";
import { SessionResults } from "./SessionResults";
import type { GameEntry } from "./useGameEntry";

/** The game that is running, or how the last one ended. */
export function SessionPanel({
  lobby,
  session,
  isHost,
  isInterrupted,
  gameEntry,
}: {
  lobby: LobbyDetails;
  session: SessionDetails;
  isHost: boolean;
  isInterrupted: boolean;
  gameEntry: GameEntry;
}) {
  const texts = useTexts(playTexts);
  const you = lobby.members.find((member) => member.you);
  const { canEnter, isEntering, error, enter } = gameEntry;
  const tookPart = session.results.some(
    ({ userId }) => userId !== undefined && userId === you?.userId,
  );
  const isActive =
    session.status === "STARTING" || session.status === "RUNNING";

  return (
    <section className="panel session">
      {gameEntry.countdown !== undefined && (
        <div className="countdown" role="status">
          <strong key={gameEntry.countdown}>
            {gameEntry.countdown || texts.go}
          </strong>
        </div>
      )}
      <h2>{isActive ? texts.currentGame : texts.lastGame}</h2>
      <SessionStatus
        session={session}
        isTakingPart={you !== undefined && you.participation !== "NONE"}
        isEntering={isEntering}
      />
      {session.rounds > 0 && <h3>{texts.lastRound(session.rounds)}</h3>}
      {session.results.length > 0 && (
        <SessionResults
          celebrate={session.status === "COMPLETED"}
          results={session.results}
          yourUserId={you?.userId}
        />
      )}
      {tookPart && (
        <SessionReward
          // Every round brings something.
          key={`${session.id} ${session.rounds}`}
          sessionId={session.id}
        />
      )}
      {session.status === "COMPLETED" && session.results.length > 0 && (
        <div className="race-bar">
          <Link to="/shop" className="button arcade-action">
            {texts.workshop}
          </Link>
          <a href="#play-again" className="button arcade-action primary">
            {texts.replay}
          </a>
        </div>
      )}
      {error && <ErrorMessage error={error} />}
      {isActive && (
        <div className="row">
          {canEnter && (
            <button
              type="button"
              className="primary"
              disabled={isEntering || isInterrupted}
              onClick={enter}
            >
              {you?.participation === "ENTERED"
                ? texts.enterAgain
                : texts.enter}
            </button>
          )}
          {isHost && (
            <CancelGame
              // A question about the start is over once the game is running.
              key={session.status}
              session={session}
              isInterrupted={isInterrupted}
            />
          )}
        </div>
      )}
    </section>
  );
}

function SessionStatus({
  session,
  isTakingPart,
  isEntering,
}: {
  session: SessionDetails;
  isTakingPart: boolean;
  isEntering: boolean;
}) {
  const texts = useTexts(playTexts);

  function describeStatus(): string | undefined {
    switch (session.status) {
      case "STARTING":
        return isTakingPart ? texts.starting : texts.startingWithoutYou;
      case "RUNNING":
        if (!isTakingPart) return texts.runningWithoutYou;
        return isEntering ? texts.entering : texts.running;
      case "COMPLETED":
        // Results speak for themselves, but not every game has some.
        return session.results.length > 0 ? undefined : texts.ended;
      case "FAILED":
      case "ABORTED":
        // Nothing was cancelled if the players had enough after some rounds.
        if (session.endReason === "CANCELLED_BY_HOST" && session.rounds > 0) {
          return texts.endedByHost;
        }
        return session.endReason && texts.endReasons[session.endReason];
    }
  }

  return (
    <div role="status">
      <p className={session.status === "FAILED" ? "error" : ""}>
        {describeStatus()}
      </p>
      {session.abortReason && (
        <p>
          {texts.reasonOfTheGame} <q>{session.abortReason}</q>
        </p>
      )}
    </div>
  );
}
