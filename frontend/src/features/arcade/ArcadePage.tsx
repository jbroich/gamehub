import { useCallback, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import {
  findCatalogGames,
  findCurrentLobby,
  findPublicLobbies,
  type ArcadeDetails,
  type CatalogGame,
  type Look,
  type PublicLobby,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { GameImage } from "../../ui/GameImage";
import { Icon, type IconName } from "../../ui/Icon";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { usePolling } from "../../ui/usePolling";
import "../catalog/catalog.css";
import { catalogTexts } from "../catalog/texts";
import { OpenLobbyButton } from "../lobby/OpenLobbyButton";
import { PublicLobbyList } from "../lobby/PublicLobbies";
import { PlayerCard } from "../profile/Showcase";
import { useOwnLook } from "../shop/OwnLookProvider";
import { PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import "./arcade.css";
import { ArcadeView, type ArcadeControls } from "./ArcadeView";
import { arcadeTexts } from "./texts";
import { useArcade } from "./useArcade";

/** The start page as a place: walk around, meet others and choose a game. */
export function ArcadePage() {
  const { loading, reload } = useLoading(findCatalogGames);
  const { generation } = useLogin();
  return (
    <LoadedContent loading={loading} reload={reload}>
      {(games) => <Arcade key={generation} games={games} />}
    </LoadedContent>
  );
}

function Arcade({ games }: { games: CatalogGame[] }) {
  const texts = useTexts(arcadeTexts);
  const { login } = useLogin();
  const { ownLook } = useOwnLook();
  const controls = useRef<ArcadeControls>(null);
  const describeWalk = useCallback(() => controls.current?.describeWalk(), []);
  const { arcade, isInterrupted, reportWalk } = useArcade(describeWalk);
  const { loading: ownLobby } = useLoading(findCurrentLobby);
  const { content: lobbies = [], refresh } = usePolling(findPublicLobbies);
  const looks = useLooks(
    [...(arcade?.visitors ?? []), ...(arcade?.elsewhere ?? [])].map(
      ({ userId }) => userId,
    ),
  );
  const [isIn3D, setIsIn3D] = useState(true);
  const showWithout3D = useCallback(() => setIsIn3D(false), []);
  const [gameSlug, setGameSlug] = useState<string>();
  const [isHelpOpen, setIsHelpOpen] = useState(true);
  const handleWalk = useCallback(() => {
    // Whoever walks knows how it works.
    setIsHelpOpen(false);
    reportWalk();
  }, [reportWalk]);
  const game = games.find(({ slug }) => slug === gameSlug);
  const joinableLobbies = lobbies.filter(({ yours }) => !yours);

  function chooseGame(slug: string) {
    if (isIn3D) controls.current?.walkToGame(slug);
    else setGameSlug(slug);
  }

  return (
    <div className="arcade" data-flat={!isIn3D || undefined}>
      {isIn3D && (
        <ArcadeView
          games={games}
          arcade={arcade}
          looks={looks}
          ownName={login.state === "LOGGED_IN" ? login.profile.displayName : ""}
          ownLook={ownLook}
          openLobbyCounts={countByGame(joinableLobbies)}
          onWalk={handleWalk}
          onGameChange={setGameSlug}
          onUnavailable={showWithout3D}
          controls={controls}
        />
      )}
      <div className="arcade-head">
        <h1>{texts.title}</h1>
        <div className="arcade-links">
          {ownLobby.state === "LOADED" && ownLobby.content && (
            <Link className="button primary" to="/lobby">
              {texts.toLobby}
              <Icon name="arrow" />
            </Link>
          )}
          <Link className="button pale" to="/">
            {texts.toList}
          </Link>
        </div>
      </div>
      <div className="arcade-notes">
        {isInterrupted && (
          <p className="arcade-note" role="status">
            {texts.interrupted}
          </p>
        )}
        {arcade?.visible === false && (
          <p className="arcade-note">
            {texts.invisible} <Link to="/profile">{texts.toVisibility}</Link>
          </p>
        )}
        {isIn3D ? (
          isHelpOpen && (
            <p className="arcade-note">
              {texts.help}{" "}
              <span className="arcade-keys">{texts.helpWithKeys}</span>
            </p>
          )
        ) : (
          <p className="arcade-note">{texts.noGraphics}</p>
        )}
      </div>
      <div className="arcade-lists">
        <People arcade={arcade} looks={looks} isOpen={!isIn3D} />
        <ArcadeList
          icon="pad"
          title={texts.games}
          count={games.length}
          isOpen={!isIn3D}
        >
          {games.length === 0 && <p className="muted">{texts.noGames}</p>}
          <ul>
            {games.map(({ slug, name }) => (
              <li key={slug}>
                <button
                  type="button"
                  className="plain"
                  aria-pressed={slug === gameSlug}
                  onClick={(event) => {
                    chooseGame(slug);
                    if (isIn3D) closeList(event.currentTarget);
                  }}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </ArcadeList>
      </div>
      <div className="arcade-machine" aria-live="polite">
        {game && (
          <Machine
            key={game.slug}
            game={game}
            lobbies={joinableLobbies.filter(
              (lobby) => lobby.game.slug === game.slug,
            )}
            refreshLobbies={refresh}
          />
        )}
      </div>
    </div>
  );
}

function countByGame(lobbies: PublicLobby[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { game } of lobbies) {
    counts[game.slug] = (counts[game.slug] ?? 0) + 1;
  }
  return counts;
}

/** So that the player sees where they walk. */
function closeList(button: HTMLElement) {
  const list = button.closest("details");
  if (!list) return;
  list.open = false;
  list.querySelector("summary")?.focus();
}

function ArcadeList({
  icon,
  title,
  count,
  isOpen,
  children,
}: {
  icon: IconName;
  title: string;
  count: number;
  /** Whether it starts open. */
  isOpen: boolean;
  children: ReactNode;
}) {
  return (
    // In 3D, there is only room for one of them.
    <details open={isOpen} name={isOpen ? undefined : "arcade-list"}>
      <summary>
        <Icon name={icon} />
        {title} <span className="arcade-count">{count}</span>
      </summary>
      <div className="arcade-list">{children}</div>
    </details>
  );
}

function People({
  arcade,
  looks,
  isOpen,
}: {
  arcade: ArcadeDetails | undefined;
  looks: Record<string, Look>;
  isOpen: boolean;
}) {
  const texts = useTexts(arcadeTexts);
  const { visitors = [], elsewhere = [] } = arcade ?? {};
  const groups = [
    { title: texts.here, players: visitors, empty: texts.nobodyHere },
    {
      title: texts.elsewhere,
      players: elsewhere,
      empty: texts.nobodyElsewhere,
    },
  ];
  return (
    <ArcadeList
      icon="people"
      title={texts.people}
      count={visitors.length + elsewhere.length}
      isOpen={isOpen}
    >
      {groups.map(({ title, players, empty }) => (
        <section key={title}>
          <h2>{title}</h2>
          {players.length === 0 && <p className="muted">{empty}</p>}
          <ul>
            {players.map(({ userId, displayName }) => (
              <li key={userId}>
                <PlayerPicture look={looks[userId]} />
                <PlayerCard
                  userId={userId}
                  name={displayName}
                  look={looks[userId] ?? {}}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </ArcadeList>
  );
}

/** What can be done at the machine in front of the player. */
function Machine({
  game,
  lobbies,
  refreshLobbies,
}: {
  game: CatalogGame;
  lobbies: PublicLobby[];
  refreshLobbies: () => Promise<void>;
}) {
  const texts = useTexts(arcadeTexts);
  const { players } = useTexts(catalogTexts);
  return (
    <section>
      <div className="arcade-game">
        <GameImage slug={game.slug} name={game.name} hasImage={game.hasImage} />
        <div>
          <h2>{game.name}</h2>
          <p className="muted">
            <Icon name="people" /> {players(game.minPlayers, game.maxPlayers)}
          </p>
          <Link to={`/games/${game.slug}`}>{texts.details}</Link>
        </div>
      </div>
      <OpenLobbyButton game={game} />
      <PublicLobbyList lobbies={lobbies} refresh={refreshLobbies} />
    </section>
  );
}
