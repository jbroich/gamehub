import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";

import { HubError, type Language, type Role } from "./api/hub";
import { defineTexts, useLanguage, useTexts } from "./i18n/language";
import { useLogin } from "./login/LoginProvider";
import { loginTexts } from "./login/texts";
import { useLoginUrl } from "./login/useLoginUrl";
import { ErrorMessage } from "./ui/states";
import { Icon } from "./ui/Icon";
import { commonTexts } from "./ui/texts";

const layoutTexts = defineTexts(
  {
    skip: "Zum Inhalt",
    signIn: "Anmelden",
    navigation: "Hauptnavigation",
    games: "Spiele",
    lobby: "Lobby",
    developer: "Meine Spiele",
    admin: "Freigaben",
    invitations: "Einladungen",
    profile: "Profil",
    language: "Sprache",
  },
  {
    skip: "Skip to content",
    signIn: "Log in",
    navigation: "Main navigation",
    games: "Games",
    lobby: "Lobby",
    developer: "My games",
    admin: "Approvals",
    invitations: "Invitations",
    profile: "Profile",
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
  const { login, notice, logOut, refreshLogin } = useLogin();
  const loginUrl = useLoginUrl();
  const texts = useTexts(layoutTexts);
  const loginText = useTexts(loginTexts);
  const common = useTexts(commonTexts);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    // Without a real page load, keyboard and screen reader would stay behind.
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    main.current?.focus();
    window.scrollTo(0, 0);
  }, [pathname]);

  const roles: Role[] = login.state === "LOGGED_IN" ? login.profile.roles : [];
  return (
    <>
      <a className="skip" href="#content">
        {texts.skip}
      </a>
      <header className="header">
        <Link className="brand" to="/">
          <span className="brand-icon">
            <Icon name="pad" />
          </span>
          <span>
            Game<b>Hub</b>
          </span>
        </Link>
        <nav aria-label={texts.navigation}>
          <NavLink to="/" end>
            <Icon name="grid" />
            {texts.games}
          </NavLink>
          {login.state === "LOGGED_IN" && (
            <NavLink to="/lobby">
              <Icon name="people" />
              {texts.lobby}
            </NavLink>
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
              <NavLink to="/invitations">
                <Icon name="link" />
                {texts.invitations}
              </NavLink>
            </>
          )}
        </nav>
        <div className="account">
          <LanguageSwitch />
          {login.state === "LOGGED_IN" && (
            <>
              <NavLink
                className="profile-link"
                to="/profile"
                title={texts.profile}
              >
                <span className="avatar" aria-hidden="true">
                  {[...login.profile.displayName][0]}
                </span>
                <span>{login.profile.displayName}</span>
              </NavLink>
              <button
                className="logout"
                type="button"
                aria-label={loginText.logOut}
                title={loginText.logOut}
                onClick={() => void logOut()}
              >
                <Icon name="logout" />
              </button>
            </>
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
    </>
  );
}
