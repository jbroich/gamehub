import { Link } from "react-router";

import { findCurrentLobby } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { useLoginUrl } from "../../login/useLoginUrl";
import { Icon } from "../../ui/Icon";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { InviteCodeForm } from "../lobby/InviteCodeForm";
import { useOwnLook } from "../shop/OwnLookProvider";
import { PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { TurnableRobot } from "./robot/TurnableRobot";
import { catalogTexts } from "./texts";

const maxPictures = 4;

/** Greets the player and leads into a lobby. */
export function HomeHero() {
  const texts = useTexts(catalogTexts);
  const { login, generation } = useLogin();
  const loginUrl = useLoginUrl();
  const { ownLook } = useOwnLook();
  return (
    <section className="hero">
      <img className="vista" src="/arcade-city.svg" alt="" />
      <TurnableRobot
        picture={login.state === "LOGGED_IN" ? ownLook.picture : undefined}
      />
      <div className="hero-copy">
        {login.state === "LOGGED_IN" ? (
          <>
            <h1>
              {texts.greeting(new Date().getHours())},{" "}
              <em>{login.profile.displayName}!</em>
            </h1>
            <OwnLobby key={generation} />
          </>
        ) : (
          <>
            <h1>{texts.welcome}</h1>
            <h2>{texts.question}</h2>
            <div className="calls">
              {login.state === "LOGGED_OUT" && (
                <a className="button primary" href={loginUrl}>
                  {texts.enter}
                  <Icon name="arrow" />
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function OwnLobby() {
  const texts = useTexts(catalogTexts);
  const { loading, reload } = useLoading(findCurrentLobby);
  const members =
    loading.state === "LOADED" ? (loading.content?.members ?? []) : [];
  const others = members.filter((member) => !member.you);
  const looks = useLooks(others.map((member) => member.userId));

  return (
    <LoadedContent loading={loading} reload={reload}>
      {(lobby) => (
        <>
          {lobby ? (
            <div className="own-lobby">
              <h2>{lobby.game.name}</h2>
              <p>
                <span className="pictures">
                  {others.slice(0, maxPictures).map(({ userId }) => (
                    <PlayerPicture key={userId} look={looks[userId]} />
                  ))}
                </span>
                {texts.waiting(others.map(({ displayName }) => displayName))}
              </p>
            </div>
          ) : (
            <h2>{texts.question}</h2>
          )}
          <div className="calls">
            {lobby && (
              <Link className="button primary" to="/lobby">
                {texts.toLobby}
                <Icon name="arrow" />
              </Link>
            )}
            <Link
              className={lobby ? "button pale" : "button primary"}
              to="/lobby/new"
            >
              <Icon name="plus" />
              {texts.newLobby}
            </Link>
            <InviteCodeForm />
          </div>
        </>
      )}
    </LoadedContent>
  );
}
