import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";

import {
  handOverHost,
  removeMember,
  type LobbyDetails,
  type LobbyMember,
  type Look,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { Confirmation } from "../../ui/Confirmation";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import { PlayerCard } from "../profile/Showcase";
import { PlayerLane } from "../shop/PlayerLane";
import { lobbyTexts } from "./texts";

type HostAction = "REMOVE" | "HAND_OVER";

/** More lanes next to each other would be too narrow for a robot. */
const maxLanesInRow = 6;
/** With more members, a free slot would take too much room from them. */
const maxMembersWithVacancy = 4;

export function MemberList({
  looks,
  lobby,
  isHost,
  isInterrupted,
  onInvite,
}: {
  looks: Record<string, Look>;
  lobby: LobbyDetails;
  /** Whether the player may decide about the others. */
  isHost: boolean;
  isInterrupted: boolean;
  onInvite: () => void;
}) {
  const texts = useTexts(lobbyTexts);
  const { isRunning, error, run } = useAction();
  const [question, setQuestion] = useState<{
    about: HostAction;
    userId: string;
  }>();
  const [done, setDone] = useState<{ action: HostAction; name: string }>();
  const { members, game } = lobby;
  // Gone together with the member it is about.
  const questionedMember = isHost
    ? members.find(({ userId }) => userId === question?.userId)
    : undefined;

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

  const rowCount = Math.ceil(members.length / maxLanesInRow);
  const style = {
    "--lanes-in-row": Math.ceil(members.length / rowCount),
    "--lane-count": members.length,
  } as CSSProperties;
  return (
    <section>
      <h2 className="visually-hidden">
        {texts.members(members.length, game.maxPlayers)}
      </h2>
      <div className="stage-note">
        <ChangeResult error={error}>{describeDone()}</ChangeResult>
      </div>
      <div
        className={rowCount > 1 ? "starting-grid crowded" : "starting-grid"}
        style={style}
      >
        <ul className="lanes">
          {members.map((member) => (
            <li key={member.userId}>
              <MemberLane member={member} look={looks[member.userId]}>
                {member.you && (
                  <Link
                    className="lane-tool change-look"
                    to="/shop"
                    title={texts.changeLook}
                    aria-label={texts.changeLook}
                  >
                    <Icon name="wrench" />
                  </Link>
                )}
                {isHost && !member.you && (
                  <div className="host-tools">
                    <button
                      type="button"
                      className="lane-tool"
                      title={texts.handOver}
                      aria-label={texts.handOverName(member.displayName)}
                      disabled={isRunning || isInterrupted}
                      onClick={() =>
                        setQuestion({
                          about: "HAND_OVER",
                          userId: member.userId,
                        })
                      }
                    >
                      <Icon name="crown" />
                    </button>
                    <button
                      type="button"
                      className="lane-tool"
                      title={texts.remove}
                      aria-label={texts.removeName(member.displayName)}
                      disabled={isRunning || isInterrupted}
                      onClick={() =>
                        setQuestion({ about: "REMOVE", userId: member.userId })
                      }
                    >
                      <Icon name="removePerson" />
                    </button>
                  </div>
                )}
              </MemberLane>
            </li>
          ))}
        </ul>
        {members.length < game.maxPlayers &&
          members.length <= maxMembersWithVacancy && (
            <button type="button" className="vacancy" onClick={onInvite}>
              <span>
                <Icon name="plus" />
                {texts.vacancy} <small>{texts.vacancyHint}</small>
              </span>
            </button>
          )}
      </div>
      {question && questionedMember && (
        <Dialog
          title={
            question.about === "REMOVE"
              ? texts.removeName(questionedMember.displayName)
              : texts.handOverName(questionedMember.displayName)
          }
          onClose={() => setQuestion(undefined)}
        >
          <Confirmation
            confirmLabel={
              question.about === "REMOVE"
                ? texts.removeName(questionedMember.displayName)
                : texts.handOverName(questionedMember.displayName)
            }
            isRunning={isRunning || isInterrupted}
            onConfirm={() => void decide(question.about, questionedMember)}
            onCancel={() => setQuestion(undefined)}
          >
            {question.about === "REMOVE"
              ? texts.removeWarning(questionedMember.displayName)
              : texts.handOverWarning(questionedMember.displayName)}
          </Confirmation>
        </Dialog>
      )}
    </section>
  );
}

function MemberLane({
  member,
  look,
  children,
}: {
  member: LobbyMember;
  look: Look | undefined;
  children: ReactNode;
}) {
  const texts = useTexts(lobbyTexts);
  return (
    <PlayerLane
      name={member.displayName}
      look={look}
      nameAction={
        <PlayerCard
          userId={member.userId}
          name={member.displayName}
          look={look}
        />
      }
      badges={
        <>
          {member.host && (
            <span className="tag host">
              <Icon name="crown" />
              {texts.host}
            </span>
          )}{" "}
          {member.you && <span className="tag">{texts.you}</span>}{" "}
          {member.ready ? (
            // The host always counts as ready, so that is nothing to show.
            <span className={member.host ? "visually-hidden" : "tag ready"}>
              <Icon name="check" />
              <span className="visually-hidden">{texts.ready}</span>
            </span>
          ) : (
            <span className="tag waiting">{texts.notReady}</span>
          )}{" "}
          {!member.connected &&
            // The game opens in the same tab, so players leave the lobby for it.
            (member.participation === "ENTERED" ? (
              <span className="tag">{texts.inTheGame}</span>
            ) : (
              <span className="tag not-connected">{texts.notConnected}</span>
            ))}
        </>
      }
    >
      {children}
    </PlayerLane>
  );
}
