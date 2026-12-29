import "./arena.css";
import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router";

import {
  findCurrentLobby,
  leaveLobby,
  type LobbyDetails,
  type Look,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { useAction } from "../../login/useAction";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { CallablePlayers } from "../calls/CallablePlayers";
import { focusOnce } from "../../ui/Confirmation";
import { PlayerScene } from "../shop/PlayerLane";
import { PlayerName, PlayerTitle } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { ArenaBar } from "./ArenaBar";
import { ArenaHead } from "./ArenaHead";
import { InviteCodeForm } from "./InviteCodeForm";
import { InviteDialog } from "./InviteDialog";
import { LobbyCreation } from "./LobbyCreation";
import { LeaveLobby } from "./LeaveLobby";
import { LobbyEnded } from "./LobbyEnded";
import { LobbyVisibility } from "./LobbyVisibility";
import { MemberList } from "./MemberList";
import { PublicLobbies } from "./PublicLobbies";
import { playTexts } from "./playTexts";
import { SessionNotice } from "./SessionNotice";
import { lobbyTexts } from "./texts";
import { useGameEntry } from "./useGameEntry";
import { useLobbyConnection } from "./useLobbyConnection";
import type { LobbyPageState } from "./useLobbyEntry";
import { useLobbyNews, type LobbyNews } from "./useLobbyNews";
import { useSeenResult } from "./useSeenResult";
import { findWinners, VictoryView } from "./VictoryView";

export function LobbyPage({
  leaveTo,
}: {
  /** Opens a page outside of the hub, here the game. */
  leaveTo: (address: string) => void;
}) {
  const texts = useTexts(lobbyTexts);
  // Another one with every navigation, also from this page to itself: somebody
  // may have called the player into another lobby while they were in this one.
  const { key, state } = useLocation();
  const pageState = state as LobbyPageState | null;
  return (
    <div className="stage-page">
      <h1>{texts.title}</h1>
      <RequireLogin>
        {() => (
          <CurrentLobby
            key={key}
            isNewLobby={pageState?.isNewLobby ?? false}
            leaveTo={leaveTo}
          />
        )}
      </RequireLogin>
    </div>
  );
}

function CurrentLobby({
  isNewLobby,
  leaveTo,
}: {
  isNewLobby: boolean;
  leaveTo: (address: string) => void;
}) {
  const texts = useTexts(lobbyTexts);
  const { loading, reload } = useLoading(findCurrentLobby);
  // The player may come back into the same lobby, which then starts over.
  const [reloadCount, setReloadCount] = useState(0);

  async function loadAgain() {
    await reload();
    setReloadCount((count) => count + 1);
  }

  return (
    <LoadedContent loading={loading} reload={reload}>
      {(loadedLobby) =>
        loadedLobby ? (
          <JoinedLobby
            key={reloadCount}
            loadedLobby={loadedLobby}
            isNewLobby={isNewLobby}
            loadAgain={loadAgain}
            leaveTo={leaveTo}
          />
        ) : (
          <>
            <div className="no-lobby">
              <p>{texts.noLobby}</p>
              <InviteCodeForm onJoined={loadAgain} />
            </div>
            <PublicLobbies onJoined={loadAgain} />
            <h2>{texts.create}</h2>
            <LobbyCreation />
          </>
        )
      }
    </LoadedContent>
  );
}

function JoinedLobby({
  loadedLobby,
  isNewLobby,
  loadAgain,
  leaveTo,
}: {
  loadedLobby: LobbyDetails;
  isNewLobby: boolean;
  loadAgain: () => Promise<void>;
  leaveTo: (address: string) => void;
}) {
  const view = useLobbyConnection(loadedLobby);
  const leaving = useAction();
  const [hasLeft, setHasLeft] = useState(false);

  const leave = () =>
    leaving.run(async (csrf) => {
      await leaveLobby(csrf, loadedLobby.id);
      setHasLeft(true);
    });

  // The connection may end before the hub has answered the request to leave.
  if (hasLeft || (leaving.isRunning && view.state === "ENDED")) {
    return <LobbyEnded ending="LEFT" loadAgain={loadAgain} />;
  }
  if (view.state === "ENDED") {
    return <LobbyEnded ending={view.ending} loadAgain={loadAgain} />;
  }
  const isInterrupted = view.state === "INTERRUPTED";
  return (
    <LobbyContent
      lobby={view.lobby}
      isNewLobby={isNewLobby}
      isInterrupted={isInterrupted}
      leaveTo={leaveTo}
    >
      <LeaveLobby
        lobby={view.lobby}
        error={leaving.error}
        isDisabled={leaving.isRunning || isInterrupted}
        onLeave={() => void leave()}
      />
    </LobbyContent>
  );
}

function LobbyContent({
  lobby,
  isNewLobby,
  isInterrupted,
  leaveTo,
  children,
}: {
  lobby: LobbyDetails;
  isNewLobby: boolean;
  isInterrupted: boolean;
  leaveTo: (address: string) => void;
  /** How to leave the lobby. */
  children: ReactNode;
}) {
  const texts = useTexts(lobbyTexts);
  const play = useTexts(playTexts);
  const news = useLobbyNews(lobby);
  const looks = useLooks(lobby.members.map((member) => member.userId));
  // Not in the bar, which changes together with the game. It could not tell a
  // game that just got ready from one the player came back from.
  const gameEntry = useGameEntry(lobby, leaveTo);
  // Only if the game needs more players, because it covers the button to start.
  const [isInviting, setIsInviting] = useState(
    isNewLobby && lobby.members.length < lobby.game.minPlayers,
  );
  const isHost = lobby.members.some((member) => member.you && member.host);
  const { session } = lobby;
  const { isResultSeen, hideResult, showResult } = useSeenResult(session);
  const [hasCelebrated, setHasCelebrated] = useState(false);
  const hasWinner = session !== undefined && findWinners(session).length > 0;
  return (
    <div className="stage-content">
      {/* Always there, because screen readers only notice changes in them. */}
      <div role="status" className="stage-note">
        {isInterrupted && <p className="notice">{texts.interrupted}</p>}
      </div>
      <p role="status" className="visually-hidden">
        {news.map(({ about, name }) => texts.news[about](name)).join(" ")}
      </p>
      {gameEntry.countdown === undefined ? (
        <Arrival news={news} looks={looks} />
      ) : (
        <div className="countdown" role="status">
          <strong key={gameEntry.countdown}>
            {gameEntry.countdown || play.go}
          </strong>
        </div>
      )}
      {hasWinner && !isResultSeen ? (
        <VictoryView
          lobby={lobby}
          session={session}
          onPlayAgain={() => {
            hideResult();
            setHasCelebrated(true);
          }}
        />
      ) : (
        // The button to play again is gone, so the focus continues here.
        <div
          className="arena"
          tabIndex={-1}
          ref={hasCelebrated ? focusOnce : undefined}
        >
          <ArenaHead
            lobby={lobby}
            isHost={isHost}
            isInterrupted={isInterrupted}
            onInvite={() => setIsInviting(true)}
          >
            {hasWinner && (
              <button type="button" className="plain" onClick={showResult}>
                {play.showLastGame}
              </button>
            )}
            {children}
          </ArenaHead>
          {session && <SessionNotice lobby={lobby} session={session} />}
          <MemberList
            looks={looks}
            lobby={lobby}
            isHost={isHost}
            isInterrupted={isInterrupted}
            onInvite={() => setIsInviting(true)}
          />
          <ArenaBar
            lobby={lobby}
            isInterrupted={isInterrupted}
            gameEntry={gameEntry}
          />
          {isInviting && (
            <InviteDialog
              inviteCode={lobby.inviteCode}
              callablePlayers={
                <CallablePlayers
                  lobbyId={lobby.id}
                  isInterrupted={isInterrupted}
                />
              }
              onClose={() => setIsInviting(false)}
            >
              <LobbyVisibility
                lobby={lobby}
                isHost={isHost}
                isInterrupted={isInterrupted}
              />
            </InviteDialog>
          )}
        </div>
      )}
    </div>
  );
}

const arrivalDuration = 2000;

/** Announces whoever came in last, for a moment. */
function Arrival({
  news,
  looks,
}: {
  news: LobbyNews[];
  looks: Record<string, Look>;
}) {
  const texts = useTexts(lobbyTexts);
  const arrival = news.findLast(({ about }) => about === "JOINED");
  const [dismissed, setDismissed] = useState<LobbyNews>();
  useEffect(() => {
    if (!arrival) return;
    const timer = window.setTimeout(
      () => setDismissed(arrival),
      arrivalDuration,
    );
    return () => window.clearTimeout(timer);
  }, [arrival]);
  if (!arrival?.userId || arrival === dismissed) return null;
  const look = looks[arrival.userId];
  return (
    // The news are read out anyway.
    <div className="arrival" key={arrival.userId} aria-hidden="true">
      <div className="arrival-banner" data-frame={look?.frame ?? "NONE"}>
        <PlayerScene look={look} />
        <strong>
          <PlayerName name={arrival.name} look={look} />
        </strong>
        <span>{texts.hasArrived}</span>
        <PlayerTitle look={look} />
      </div>
    </div>
  );
}
