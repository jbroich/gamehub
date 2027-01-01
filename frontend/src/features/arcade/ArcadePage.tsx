import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";

import {
  findCatalogGames,
  findCurrentLobby,
  findPublicLobbies,
  type ArcadeDetails,
  type CatalogGame,
  type Look,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { Icon, type IconName } from "../../ui/Icon";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { usePolling } from "../../ui/usePolling";
import "../catalog/catalog.css";
import { catalogTexts } from "../catalog/texts";
import { useFavorites } from "../catalog/useFavorites";
import { useGameFilter } from "../catalog/useGameFilter";
import { PublicLobbyList } from "../lobby/PublicLobbies";
import { FriendMark } from "../friends/FriendMark";
import { useFriends } from "../friends/PlayerNewsProvider";
import { PlayerCard } from "../profile/Showcase";
import { useOwnLook } from "../shop/OwnLookProvider";
import { PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import "./arcade.css";
import type { ArcadeControls, ArcadeView } from "./ArcadeView";
import { ArcadeActions } from "./ArcadeActions";
import { ArcadeMusic } from "./ArcadeMusic";
import { GameConsole } from "./GameConsole";
import { SpotPanel } from "./SpotPanel";
import { arcadeTexts } from "./texts";
import { useArcade } from "./useArcade";
import type { ArcadeSpot } from "./world/ArcadeWorld";

/** Most visits do not lead here, so only those that do load the graphics. */
async function loadArcade() {
  const [games, { ArcadeView: View }] = await Promise.all([
    findCatalogGames(),
    import("./ArcadeView"),
  ]);
  return { games, View };
}

/** The start page as a place: walk around, meet others and choose a game. */
export function ArcadePage() {
  const { loading, reload } = useLoading(loadArcade);
  const { generation } = useLogin();
  return (
    <LoadedContent loading={loading} reload={reload}>
      {({ games, View }) => (
        <Arcade key={generation} games={games} View={View} />
      )}
    </LoadedContent>
  );
}

function Arcade({
  games,
  View,
}: {
  games: CatalogGame[];
  View: typeof ArcadeView;
}) {
  const texts = useTexts(arcadeTexts);
  const { login } = useLogin();
  const { ownLook } = useOwnLook();
  const controls = useRef<ArcadeControls>(null);
  const describeWalk = useCallback(() => controls.current?.describeWalk(), []);
  const { arcade, isInterrupted, reportWalk, reportGesture } =
    useArcade(describeWalk);
  const { loading: ownLobby } = useLoading(findCurrentLobby);
  const { content: publicLobbies, refresh } = usePolling(findPublicLobbies);
  const lobbies = useMemo(
    () => publicLobbies?.filter(({ yours }) => !yours) ?? [],
    [publicLobbies],
  );
  const looks = useLooks(
    [...(arcade?.visitors ?? []), ...(arcade?.elsewhere ?? [])].map(
      ({ userId }) => userId,
    ),
  );
  const [isIn3D, setIsIn3D] = useState(true);
  const showWithout3D = useCallback(() => setIsIn3D(false), []);
  const [spot, setSpot] = useState<ArcadeSpot>();
  const [chosenSlug, setChosenSlug] = useState<string>();
  const { favorites } = useFavorites();
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const filter = useGameFilter(games, favoritesOnly ? favorites : undefined);
  const { matches } = filter;
  const chosenGame = matches.find(({ slug }) => slug === chosenSlug);
  const { players } = useTexts(catalogTexts);
  const monitorGames = useMemo(
    () =>
      matches.map(({ slug, name, hasImage, minPlayers, maxPlayers }) => ({
        slug,
        name,
        hasImage,
        details: players(minPlayers, maxPlayers),
      })),
    [matches, players],
  );
  const [isHelpOpen, setIsHelpOpen] = useState(true);
  const handleWalk = useCallback(() => {
    // Whoever walks knows how it works.
    setIsHelpOpen(false);
    reportWalk();
  }, [reportWalk]);
  const lobbyInFront =
    spot?.kind === "PORTAL"
      ? lobbies.find(({ id }) => id === spot.lobbyId)
      : undefined;
  const leaveSpot = () => controls.current?.leaveSpot();

  return (
    <div className="arcade" data-flat={!isIn3D || undefined}>
      {isIn3D && (
        <View
          games={monitorGames}
          chosenSlug={chosenGame?.slug}
          lobbies={lobbies}
          arcade={arcade}
          looks={looks}
          ownName={login.state === "LOGGED_IN" ? login.profile.displayName : ""}
          ownLook={ownLook}
          onWalk={handleWalk}
          onGesture={reportGesture}
          onSpotChange={setSpot}
          onGameChoice={setChosenSlug}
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
          icon="globe"
          title={texts.lobbies}
          count={lobbies.length}
          isOpen={!isIn3D}
        >
          {lobbies.length === 0 && <p className="muted">{texts.noLobbies}</p>}
          <PublicLobbyList lobbies={lobbies} refresh={refresh} />
        </ArcadeList>
        {isIn3D && (
          <button
            type="button"
            className="primary"
            onClick={() => controls.current?.walkToMonitor()}
          >
            <Icon name="pad" />
            {texts.games}
          </button>
        )}
      </div>
      {isIn3D && (
        <div className="arcade-actions">
          <ArcadeMusic />
          <ArcadeActions
            onGesture={(gesture) => controls.current?.makeGesture(gesture)}
          />
        </div>
      )}
      <div className="arcade-spot">
        {(!isIn3D || spot?.kind === "MONITOR") && (
          <GameConsole
            games={games}
            filter={filter}
            favoritesOnly={favoritesOnly}
            onFavoritesOnlyChange={setFavoritesOnly}
            chosenGame={chosenGame}
            onChoose={setChosenSlug}
            lobbies={lobbies}
            refreshLobbies={refresh}
            onClose={isIn3D ? leaveSpot : undefined}
          />
        )}
        {isIn3D && lobbyInFront && (
          <SpotPanel
            key={lobbyInFront.id}
            title={texts.openLobby}
            onClose={leaveSpot}
          >
            <PublicLobbyList lobbies={[lobbyInFront]} refresh={refresh} />
          </SpotPanel>
        )}
      </div>
    </div>
  );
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
  const { isFriend } = useFriends();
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
                {isFriend(userId) && <FriendMark />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </ArcadeList>
  );
}
