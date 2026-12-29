import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";

import { HubError, type Language, type Profile } from "./api/hub";
import { defineTexts, useLanguage, useTexts } from "./i18n/language";
import { GameCalls } from "./features/calls/GameCalls";
import { useOwnLook } from "./features/shop/OwnLookProvider";
import { PlayerName, PlayerPicture } from "./features/shop/PlayerLook";
import { useLogin } from "./login/LoginProvider";
import { loginTexts } from "./login/texts";
import { useLoginUrl } from "./login/useLoginUrl";
import { ErrorMessage } from "./ui/states";
import { ThemeSwitch } from "./ui/ThemeSwitch";
import { Icon, type IconName } from "./ui/Icon";
import { commonTexts } from "./ui/texts";

const layoutTexts = defineTexts(
  {
    skip: "Zum Inhalt",
    signIn: "Anmelden",
    navigation: "Hauptnavigation",
    games: "Spiele",
    lobby: "Lobby",
    leaderboard: "Rangliste",
    developer: "Meine Spiele",
    admin: "Freigaben",
    people: "Leute",
    profile: "Mein Profil",
    account: "Mein Konto",
    achievements: "Erfolge",
    shop: "Werkstatt",
    language: "Sprache",
    volts: (volts: string) => `${volts} Volt`,
  },
  {
    skip: "Skip to content",
    signIn: "Log in",
    navigation: "Main navigation",
    games: "Games",
    lobby: "Lobby",
    leaderboard: "Leaderboard",
    developer: "My games",
    admin: "Approvals",
    people: "People",
    profile: "My profile",
    account: "My account",
    achievements: "Achievements",
    shop: "Workshop",
    language: "Language",
    volts: (volts: string) => `${volts} volts`,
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

/** What belongs to the player, and what only developers and admins need. */
function AccountMenu({ profile }: { profile: Profile }) {
  const texts = useTexts(layoutTexts);
  const loginText = useTexts(loginTexts);
  const { logOut } = useLogin();
  const { ownLook } = useOwnLook();
  const menu = useRef<HTMLDetailsElement>(null);

  function closeMenu() {
    if (menu.current) menu.current.open = false;
  }

  useEffect(() => {
    function closeFromOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target))
        closeMenu();
    }
    document.addEventListener("pointerdown", closeFromOutside);
    return () => document.removeEventListener("pointerdown", closeFromOutside);
  }, []);

  const links: { to: string; icon: IconName; label: string }[] = [
    { to: "/profile", icon: "person", label: texts.profile },
  ];
  if (profile.roles.includes("DEVELOPER")) {
    links.push({ to: "/developer", icon: "code", label: texts.developer });
  }
  if (profile.roles.includes("ADMIN")) {
    links.push(
      { to: "/admin", icon: "approve", label: texts.admin },
      { to: "/people", icon: "addPerson", label: texts.people },
    );
  }

  return (
    <details
      ref={menu}
      className="person"
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          closeMenu();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        closeMenu();
        event.currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary aria-label={texts.account} title={texts.account}>
        <PlayerPicture look={ownLook} />
      </summary>
      <div className="options">
        <p className="own-name">
          <PlayerName name={profile.displayName} look={ownLook} />
        </p>
        {links.map(({ to, icon, label }) => (
          <NavLink key={to} to={to} onClick={closeMenu}>
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
        <LanguageSwitch />
        <ThemeSwitch hasLabel />
        <button type="button" onClick={() => void logOut()}>
          <Icon name="logout" />
          {loginText.logOut}
        </button>
      </div>
    </details>
  );
}

function VoltChip() {
  const texts = useTexts(layoutTexts);
  const { language } = useLanguage();
  const { balance } = useOwnLook();
  if (balance === undefined) return null;
  return (
    <Link className="volt-chip" to="/shop">
      <Icon name="bolt" />
      {/* The hub may count less than before, and nobody has debts here. */}
      {texts.volts(
        new Intl.NumberFormat(language).format(Math.max(balance, 0)),
      )}
    </Link>
  );
}

/** Fill the window from edge to edge, instead of being a page in it. */
const stages = ["/lobby", "/shop"];

export function Layout() {
  const { login, generation, notice, refreshLogin } = useLogin();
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

  const isInCatalog =
    pathname === "/" ||
    pathname === "/lobby/new" ||
    pathname.startsWith("/games/");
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
          <Link to="/" aria-current={isInCatalog ? "page" : undefined}>
            <Icon name="pad" />
            {texts.games}
          </Link>
          {login.state === "LOGGED_IN" && (
            <>
              <NavLink to="/lobby" end>
                <Icon name="arena" />
                {texts.lobby}
              </NavLink>
              <NavLink to="/leaderboard">
                <Icon name="trophy" />
                {texts.leaderboard}
              </NavLink>
              <NavLink to="/achievements">
                <Icon name="award" />
                {texts.achievements}
              </NavLink>
              <NavLink to="/shop">
                <Icon name="wrench" />
                {texts.shop}
              </NavLink>
            </>
          )}
        </nav>
        <div className="account">
          {login.state === "LOGGED_IN" ? (
            <>
              <VoltChip key={generation} />
              <AccountMenu profile={login.profile} />
            </>
          ) : (
            <>
              <ThemeSwitch />
              <LanguageSwitch />
            </>
          )}
          {login.state === "LOGGED_OUT" && (
            <a
              className="button primary"
              href={loginUrl}
              aria-label={loginText.logIn}
            >
              {texts.signIn}
            </a>
          )}
        </div>
      </header>
      <main
        id="content"
        ref={main}
        tabIndex={-1}
        className={stages.includes(pathname) ? "stage" : undefined}
      >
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
