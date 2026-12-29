import "./arena.css";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";

import { findCurrentLobby, leaveLobby, type LobbyDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { useAction } from "../../login/useAction";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { CallablePlayers } from "../calls/CallablePlayers";
import { PlayerLane } from "../shop/PlayerLane";
import { useLooks } from "../shop/useLooks";
import { GamePanel } from "./GamePanel";
import { InviteCodeForm } from "./InviteCodeForm";
import { InvitePanel } from "./InvitePanel";
import { LeaveLobby } from "./LeaveLobby";
import { LobbyEnded } from "./LobbyEnded";
import { LobbyStatus } from "./LobbyStatus";
import { LobbyVisibility } from "./LobbyVisibility";
import { MemberList } from "./MemberList";
import { PublicLobbies } from "./PublicLobbies";
import { ReadyButton } from "./ReadyButton";
import { SessionPanel } from "./SessionPanel";
import { StartGame } from "./StartGame";
import { lobbyTexts } from "./texts";
import { useGameEntry } from "./useGameEntry";
import { useLobbyConnection } from "./useLobbyConnection";
import { useLobbyNews } from "./useLobbyNews";

export function LobbyPage({
  leaveTo,
}: {
  /** Opens a page outside of the hub, here the game. */
  leaveTo: (address: string) => void;
}) {
  const texts = useTexts(lobbyTexts);
  // Another one with every navigation, also from this page to itself: somebody
  // may have called the player into another lobby while they were in this one.
  const { key } = useLocation();
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin>
        {() => <CurrentLobby key={key} leaveTo={leaveTo} />}
      </RequireLogin>
    </>
  );
}

function CurrentLobby({ leaveTo }: { leaveTo: (address: string) => void }) {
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
            loadAgain={loadAgain}
            leaveTo={leaveTo}
          />
        ) : (
          <>
            <EmptyMessage>
              <p>{texts.noLobby}</p>
              <p>{texts.noLobbyHint}</p>
              <div className="row">
                <Link className="button primary" to="/">
                  {texts.toGames}
                </Link>
                <InviteCodeForm onJoined={loadAgain} />
              </div>
            </EmptyMessage>
            <PublicLobbies onJoined={loadAgain} />
          </>
        )
      }
    </LoadedContent>
  );
}

function JoinedLobby({
  loadedLobby,
  loadAgain,
  leaveTo,
}: {
  loadedLobby: LobbyDetails;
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
  isInterrupted,
  leaveTo,
  children,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
  leaveTo: (address: string) => void;
  /** How to leave the lobby. */
  children: ReactNode;
}) {
  const texts = useTexts(lobbyTexts);
  const news = useLobbyNews(lobby);
  const arrival = news.findLast(({ about }) => about === "JOINED");
  const [dismissed, setDismissed] = useState<typeof arrival>();
  useEffect(() => {
    if (!arrival) return;
    const timer = window.setTimeout(() => setDismissed(arrival), 2000);
    return () => window.clearTimeout(timer);
  }, [arrival]);
  const looks = useLooks(lobby.members.map((member) => member.userId));
  // Not in the panel, which only appears together with the game. It could not
  // tell a game that just got ready from one the player came back from.
  const gameEntry = useGameEntry(lobby, leaveTo);
  const you = lobby.members.find((member) => member.you);
  const isHost = you?.host ?? false;
  return (
    <div className="arena">
      {/* Always there, because screen readers only notice changes in them. */}
      <div role="status">
        {isInterrupted && <p className="notice">{texts.interrupted}</p>}
      </div>
      <p role="status" className="lobby-news">
        {news.map(({ about, name }) => texts.news[about](name)).join(" ")}
      </p>
      {arrival?.userId &&
        arrival !== dismissed &&
        gameEntry.countdown === undefined && (
          <div className="arrival" key={arrival.userId} aria-hidden="true">
            <PlayerLane name={arrival.name} look={looks[arrival.userId]} />
          </div>
        )}
      {lobby.session && (
        <SessionPanel
          lobby={lobby}
          session={lobby.session}
          isHost={isHost}
          isInterrupted={isInterrupted}
          gameEntry={gameEntry}
        />
      )}
      <div className="arena-head">
        <div>
          <GamePanel
            lobby={lobby}
            isHost={isHost}
            isInterrupted={isInterrupted}
          />
          <h2>{texts.members(lobby.members.length, lobby.game.maxPlayers)}</h2>
        </div>
        <a className="button" href="#invite-players">
          {texts.invite}
        </a>
      </div>
      <MemberList
        looks={looks}
        lobby={lobby}
        isHost={isHost}
        isInterrupted={isInterrupted}
      />
      <div className="race-bar" id="play-again" tabIndex={-1}>
        <LobbyStatus lobby={lobby} />
        {isHost && <StartGame lobby={lobby} isInterrupted={isInterrupted} />}
        {you && !isHost && (
          <ReadyButton
            lobbyId={lobby.id}
            isReady={you.ready}
            isInterrupted={isInterrupted}
          />
        )}
      </div>
      <div className="arena-controls">
        {children}
        <InvitePanel
          inviteCode={lobby.inviteCode}
          callablePlayers={
            <CallablePlayers lobbyId={lobby.id} isInterrupted={isInterrupted} />
          }
        >
          <LobbyVisibility
            lobby={lobby}
            isHost={isHost}
            isInterrupted={isInterrupted}
          />
        </InvitePanel>
      </div>
    </div>
  );
}
