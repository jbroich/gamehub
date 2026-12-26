import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";

import { createLoginUrl, type Language, type Role } from "./api/hub";
import { defineTexts, useLanguage, useTexts } from "./i18n/language";
import { useLogin } from "./login/LoginProvider";
import { loginTexts } from "./login/texts";

const layoutTexts = defineTexts(
  {
    skip: "Zum Inhalt",
    navigation: "Hauptnavigation",
    games: "Spiele",
    developer: "Meine Spiele",
    admin: "Freigaben",
    profile: "Profil",
    language: "Sprache",
  },
  {
    skip: "Skip to content",
    navigation: "Main navigation",
    games: "Games",
    developer: "My games",
    admin: "Approvals",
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
  const { login, notice, logOut } = useLogin();
  const { language } = useLanguage();
  const texts = useTexts(layoutTexts);
  const loginText = useTexts(loginTexts);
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
          GameHub
        </Link>
        <nav aria-label={texts.navigation}>
          <NavLink to="/" end>
            {texts.games}
          </NavLink>
          {roles.includes("DEVELOPER") && (
            <NavLink to="/developer">{texts.developer}</NavLink>
          )}
          {roles.includes("ADMIN") && (
            <NavLink to="/admin">{texts.admin}</NavLink>
          )}
        </nav>
        <div className="account">
          <LanguageSwitch />
          {login.state === "LOGGED_IN" && (
            <>
              <NavLink to="/profile" title={texts.profile}>
                {login.profile.displayName}
              </NavLink>
              <button type="button" onClick={() => void logOut()}>
                {loginText.logOut}
              </button>
            </>
          )}
          {login.state === "LOGGED_OUT" && (
            <a className="button primary" href={createLoginUrl(language)}>
              {loginText.logIn}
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
        <Outlet />
      </main>
    </>
  );
}
