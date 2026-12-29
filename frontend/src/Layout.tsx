import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";

import { HubError, type Language, type Role } from "./api/hub";
import { defineTexts, useLanguage, useTexts } from "./i18n/language";
import { GameCalls } from "./features/calls/GameCalls";
import { useOwnLook } from "./features/shop/OwnLookProvider";
import { PlayerPicture } from "./features/shop/PlayerLook";
import { useLogin } from "./login/LoginProvider";
import { loginTexts } from "./login/texts";
import { useLoginUrl } from "./login/useLoginUrl";
import { ErrorMessage } from "./ui/states";
import { ThemeSwitch } from "./ui/ThemeSwitch";
import { Icon } from "./ui/Icon";
import { commonTexts } from "./ui/texts";

const layoutTexts = defineTexts(
  {
    skip: "Zum Inhalt",
    signIn: "Anmelden",
    navigation: "Hauptnavigation",
    games: "Spiele",
    favorites: "Favoriten",
    lobby: "Lobby",
    leaderboard: "Rangliste",
    developer: "Meine Spiele",
    admin: "Freigaben",
    people: "Leute",
    profile: "Profil",
    achievements: "Erfolge",
    shop: "Werkstatt",
    language: "Sprache",
  },
  {
    skip: "Skip to content",
    signIn: "Log in",
    navigation: "Main navigation",
    games: "Games",
    favorites: "Favorites",
    lobby: "Lobby",
    leaderboard: "Leaderboard",
    developer: "My games",
    admin: "Approvals",
    people: "People",
    profile: "Profile",
    achievements: "Achievements",
    shop: "Workshop",
    language: "Language",
  },
);

const languages: { language: Language; label: string }[] = [
  { language: "DE", label: "Deutsch" },
  { language: "EN", label: "English" },
];

function LanguageSwitch() {
  const { language: currentLanguage } = useLanguage();
  const { chooseLanguage } = useLogin();
  const texts = useTexts(layoutTexts);
  return (
    <div className="language" role="group" aria-label={texts.language}>
      {languages.map(({ language, label }) => (
        <button
          key={language}
          type="button"
          lang={language.toLowerCase()}
          title={label}
          aria-label={label}
          aria-pressed={language === currentLanguage}
          onClick={() => void chooseLanguage(language)}
        >
          {language}
        </button>
      ))}
    </div>
  );
}

export function Layout() {
  const { login, generation, notice, logOut, refreshLogin } = useLogin();
  const { ownLook } = useOwnLook();
  const loginUrl = useLoginUrl();
  const texts = useTexts(layoutTexts);
  const loginText = useTexts(loginTexts);
  const common = useTexts(commonTexts);
  const main = useRef<HTMLElement>(null);
  const { pathname, search } = useLocation();
  const favoritesOnly =
    pathname === "/" && new URLSearchParams(search).has("favorites");
  const account = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (
        account.current &&
        event.target instanceof Node &&
        !account.current.contains(event.target)
      )
        account.current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const previousPathname = useRef(pathname);

  useEffect(() => {
    // Without a real page load, keyboard and screen reader would stay behind.
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [pathname]);

  const roles: Role[] = login.state === "LOGGED_IN" ? login.profile.roles : [];
  const arcadeNav =
    login.state === "LOGGED_IN" &&
    !roles.includes("DEVELOPER") &&
    !roles.includes("ADMIN") &&
    (["/", "/lobby", "/shop", "/leaderboard", "/achievements"].includes(
      pathname,
    ) ||
      pathname.startsWith("/games/"));
  return (
    <>
      <a className="skip" href="#content">
        {texts.skip}
      </a>
      <header className="header">
        <Link className="brand" to="/">
          GameHub
        </Link>
        <nav
          aria-label={texts.navigation}
          className={arcadeNav ? "arcade-nav" : undefined}
        >
          <Link
            to="/"
            aria-current={
              pathname === "/" && !favoritesOnly ? "page" : undefined
            }
          >
            <Icon name="grid" />
            {texts.games}
          </Link>
          <Link
            to="/?favorites"
            aria-current={favoritesOnly ? "page" : undefined}
          >
            <Icon name="heart" />
            {texts.favorites}
          </Link>
          {login.state === "LOGGED_IN" && (
            <>
              <NavLink to="/lobby">
                <Icon name="people" />
                {texts.lobby}
              </NavLink>
              <NavLink to="/leaderboard">
                <Icon name="trophy" />
                {texts.leaderboard}
              </NavLink>
              {arcadeNav && (
                <>
                  <NavLink to="/achievements">
                    <Icon name="bolt" />
                    {texts.achievements}
                  </NavLink>
                  <NavLink to="/shop">
                    <Icon name="bag" />
                    {texts.shop}
                  </NavLink>
                </>
              )}
            </>
          )}
          {roles.includes("DEVELOPER") && (
            <NavLink to="/developer">
              <Icon name="code" />
              {texts.developer}
            </NavLink>
          )}
          {roles.includes("ADMIN") && (
            <>
              <NavLink to="/admin">
                <Icon name="approve" />
                {texts.admin}
              </NavLink>
              <NavLink to="/people">
                <Icon name="addPerson" />
                {texts.people}
              </NavLink>
            </>
          )}
        </nav>
        <div className="account">
          <ThemeSwitch />
          {login.state !== "LOGGED_IN" && <LanguageSwitch />}
          {login.state === "LOGGED_IN" && (
            <details
              ref={account}
              className="person"
              onBlur={(event) => {
                if (
                  event.relatedTarget instanceof Node &&
                  !event.currentTarget.contains(event.relatedTarget)
                )
                  event.currentTarget.open = false;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary>
                <PlayerPicture look={ownLook} />
                <span>{login.profile.displayName}</span>
                <Icon name="down" />
              </summary>
              <div className="options">
                <LanguageSwitch />
                <NavLink
                  className="profile-link"
                  to="/profile"
                  onClick={() => {
                    if (account.current) account.current.open = false;
                  }}
                  title={texts.profile}
                >
                  <span className="avatar" aria-hidden="true">
                    {[...login.profile.displayName][0]}
                  </span>
                  <span>{texts.profile}</span>
                </NavLink>
                {!arcadeNav && (
                  <>
                    {" "}
                    <NavLink
                      className="profile-link"
                      to="/achievements"
                      onClick={() => {
                        if (account.current) account.current.open = false;
                      }}
                    >
                      <Icon name="bolt" />
                      <span>{texts.achievements}</span>
                    </NavLink>
                    <NavLink
                      className="profile-link"
                      to="/shop"
                      onClick={() => {
                        if (account.current) account.current.open = false;
                      }}
                    >
                      <Icon name="bag" />
                      <span>{texts.shop}</span>
                    </NavLink>
                  </>
                )}
                <button
                  className="logout"
                  type="button"
                  aria-label={loginText.logOut}
                  title={loginText.logOut}
                  onClick={() => void logOut()}
                >
                  <Icon name="logout" />
                  {loginText.logOut}
                </button>
              </div>
            </details>
          )}
          {login.state === "LOGGED_OUT" && (
            <a
              className="button primary"
              href={loginUrl}
              aria-label={loginText.logIn}
            >
              {texts.signIn}
              <Icon name="arrow" />
            </a>
          )}
        </div>
      </header>
      <main id="content" ref={main} tabIndex={-1}>
        {notice && (
          <p className="error notice" role="alert">
            {loginText[notice]}
          </p>
        )}
        {login.state === "UNREACHABLE" && (
          <div className="notice">
            <ErrorMessage error={new HubError("UNREACHABLE")} />
            <button type="button" onClick={() => void refreshLogin()}>
              {common.tryAgain}
            </button>
          </div>
        )}
        <Outlet />
      </main>
      {login.state === "LOGGED_IN" && <GameCalls key={generation} />}
    </>
  );
}
