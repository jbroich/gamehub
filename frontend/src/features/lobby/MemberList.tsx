import { useState } from "react";

import {
  handOverHost,
  removeMember,
  type LobbyDetails,
  type LobbyMember,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { Confirmation } from "../../ui/Confirmation";
import { lobbyTexts } from "./texts";

type HostAction = "REMOVE" | "HAND_OVER";

export function MemberList({
  lobby,
  isHost,
  isInterrupted,
}: {
  lobby: LobbyDetails;
  /** Whether the player may decide about the others. */
  isHost: boolean;
  isInterrupted: boolean;
}) {
  const texts = useTexts(lobbyTexts);
  const { isRunning, error, run } = useAction();
  const [question, setQuestion] = useState<{
    about: HostAction;
    userId: string;
  }>();
  const [done, setDone] = useState<{ action: HostAction; name: string }>();
  const isDisabled = isRunning || isInterrupted;

  async function decide(action: HostAction, member: LobbyMember) {
    setDone(undefined);
    const sendDecision = action === "REMOVE" ? removeMember : handOverHost;
    const hasWorked = await run((csrf) =>
      sendDecision(csrf, lobby.id, member.userId),
    );
    if (hasWorked) setDone({ action, name: member.displayName });
    setQuestion(undefined);
  }

  function describeDone(): string | undefined {
    if (!done) return undefined;
    return done.action === "REMOVE"
      ? texts.removed(done.name)
      : texts.handedOver(done.name);
  }

  return (
    <>
      <ChangeResult error={error}>{describeDone()}</ChangeResult>
      <ul className="members">
        {lobby.members.map((member) => (
          <li key={member.userId}>
            <div className="member">
              <MemberDescription member={member} />
              {isHost && !member.you && (
                <div className="row">
                  <button
                    type="button"
                    aria-label={texts.handOverName(member.displayName)}
                    disabled={isDisabled}
                    onClick={() =>
                      setQuestion({ about: "HAND_OVER", userId: member.userId })
                    }
                  >
                    {texts.handOver}
                  </button>
                  <button
                    type="button"
                    aria-label={texts.removeName(member.displayName)}
                    disabled={isDisabled}
                    onClick={() =>
                      setQuestion({ about: "REMOVE", userId: member.userId })
                    }
                  >
                    {texts.remove}
                  </button>
                </div>
              )}
            </div>
            {isHost && question?.userId === member.userId && (
              <Confirmation
                // Another question about the same member takes the focus, too.
                key={question.about}
                confirmLabel={
                  question.about === "REMOVE"
                    ? texts.removeName(member.displayName)
                    : texts.handOverName(member.displayName)
                }
                isRunning={isDisabled}
                onConfirm={() => void decide(question.about, member)}
                onCancel={() => setQuestion(undefined)}
              >
                {question.about === "REMOVE"
                  ? texts.removeWarning(member.displayName)
                  : texts.handOverWarning(member.displayName)}
              </Confirmation>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function MemberDescription({ member }: { member: LobbyMember }) {
  const texts = useTexts(lobbyTexts);
  return (
    <p>
      <span
        className="avatar"
        aria-hidden="true"
        data-initial={[...member.displayName][0]}
      />
      <span className="member-name">{member.displayName}</span>{" "}
      {member.you && <span className="badge">{texts.you}</span>}{" "}
      {member.host && <span className="badge">{texts.host}</span>}{" "}
      <span className={member.ready ? "badge ready" : "badge"}>
        {member.ready ? texts.ready : texts.notReady}
      </span>{" "}
      {!member.connected &&
        // The game opens in the same tab, so players leave the lobby for it.
        (member.participation === "ENTERED" ? (
          <span className="badge">{texts.inTheGame}</span>
        ) : (
          <span className="badge not-connected">{texts.notConnected}</span>
        ))}
    </p>
  );
}
