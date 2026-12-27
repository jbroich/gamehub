import { Fragment, useState } from "react";

import { cancelSession, type ActiveSession } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useListChange } from "../../login/useListChange";
import { ChangeResult } from "../../ui/ChangeResult";
import { Confirmation } from "../../ui/Confirmation";
import { PointInTime } from "../../ui/PointInTime";
import { EmptyMessage } from "../../ui/states";
import { WideRow, WideTable } from "../../ui/WideTable";
import { adminTexts } from "./texts";

/** Every session takes up a place on the server, so admins can end one that somebody forgot. */
export function ActiveSessions({
  sessions,
  reload,
}: {
  sessions: ActiveSession[];
  reload: () => Promise<void>;
}) {
  const texts = useTexts(adminTexts);
  const { isRunning, error, done, change } = useListChange<{
    gameName: string;
  }>(reload);
  const [sessionIdToConfirm, setSessionIdToConfirm] = useState<string>();

  async function cancel({ id, gameName }: ActiveSession) {
    await change((csrf) => cancelSession(csrf, id), { gameName });
    setSessionIdToConfirm(undefined);
  }

  const headings = [
    texts.game,
    texts.playersInSession,
    texts.status,
    texts.startedAt,
    texts.endsAt,
    texts.actions,
  ];
  return (
    <>
      <ChangeResult error={error}>
        {done && texts.sessionCancelled(done.gameName)}
      </ChangeResult>
      {sessions.length === 0 ? (
        <EmptyMessage>
          <p>{texts.noSessions}</p>
        </EmptyMessage>
      ) : (
        <div className="panel">
          <WideTable label={texts.sessionsTitle} headings={headings}>
            {sessions.map((session) => (
              <Fragment key={session.id}>
                <tr>
                  <th scope="row" id={`game-of-${session.id}`}>
                    {session.gameName}
                  </th>
                  <td id={`players-of-${session.id}`}>
                    {session.playerNames.join(", ")}
                  </td>
                  <td>
                    <span className="badge">
                      {texts.sessionStatus[session.status]}
                    </span>
                  </td>
                  <td>
                    <PointInTime instant={session.createdAt} />
                  </td>
                  <td>
                    <PointInTime instant={session.deadlineAt} />
                  </td>
                  <td>
                    <button
                      type="button"
                      id={`cancel-${session.id}`}
                      // Several sessions may play the same game.
                      aria-labelledby={`cancel-${session.id} game-of-${session.id} players-of-${session.id}`}
                      disabled={isRunning}
                      onClick={() => setSessionIdToConfirm(session.id)}
                    >
                      {texts.cancelSession}
                    </button>
                  </td>
                </tr>
                {sessionIdToConfirm === session.id && (
                  <WideRow columnCount={headings.length}>
                    <Confirmation
                      confirmLabel={texts.cancelSessionConfirm}
                      isRunning={isRunning}
                      onConfirm={() => void cancel(session)}
                      onCancel={() => setSessionIdToConfirm(undefined)}
                    >
                      {texts.cancelSessionWarning}
                    </Confirmation>
                  </WideRow>
                )}
              </Fragment>
            ))}
          </WideTable>
        </div>
      )}
    </>
  );
}
