import type { LobbyDetails, SessionDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { SessionReward } from "../achievements/SessionReward";
import { playTexts } from "./playTexts";
import { SessionResults } from "./SessionResults";
import { findWinners, hasTakenPart } from "./VictoryView";

/** How the last game ended without a winner, or the last round of this one. */
export function SessionNotice({
  lobby,
  session,
}: {
  lobby: LobbyDetails;
  session: SessionDetails;
}) {
  const texts = useTexts(playTexts);
  const yourUserId = lobby.members.find((member) => member.you)?.userId;
  if (findWinners(session).length > 0) return null;

  function describeEnd(): string | undefined {
    if (session.status === "COMPLETED") return texts.ended;
    if (session.status !== "FAILED" && session.status !== "ABORTED") {
      return undefined;
    }
    // Nothing was cancelled if the players had enough after some rounds.
    if (session.endReason === "CANCELLED_BY_HOST" && session.rounds > 0) {
      return texts.endedByHost;
    }
    return session.endReason && texts.endReasons[session.endReason];
  }

  const end = describeEnd();
  if (!end && session.results.length === 0) return null;
  return (
    <section className="session-notice">
      {end && (
        <div role="status">
          <p className={session.status === "FAILED" ? "error" : undefined}>
            {end}
          </p>
          {session.abortReason && (
            <p>
              {texts.reasonOfTheGame} <q>{session.abortReason}</q>
            </p>
          )}
        </div>
      )}
      {session.rounds > 0 && <h3>{texts.lastRound(session.rounds)}</h3>}
      {session.results.length > 0 && (
        <SessionResults results={session.results} yourUserId={yourUserId} />
      )}
      {hasTakenPart(session, yourUserId) && (
        <SessionReward
          // Every round brings something.
          key={`${session.id} ${session.rounds}`}
          sessionId={session.id}
        />
      )}
    </section>
  );
}
