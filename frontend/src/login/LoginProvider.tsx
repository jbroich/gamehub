import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  changeProfile,
  getProfile,
  HubError,
  logout,
  type Language,
  type Profile,
} from "../api/hub";
import { disablePush } from "../features/calls/push";
import { useLanguage } from "../i18n/language";

export type Login =
  | { state: "LOADING" }
  | { state: "UNREACHABLE" }
  | { state: "LOGGED_OUT" }
  | { state: "LOGGED_IN"; profile: Profile };

/** Something that concerns the login and is shown above every page. */
export type LoginNotice =
  "LOGIN_FAILED" | "LOGIN_CHANGED" | "LOGOUT_INCOMPLETE";

interface LoginContextContent {
  login: Login;
  notice: LoginNotice | undefined;
  /** Changes with the login, so that no form keeps input from the old one. */
  generation: number;
  /** Loads the profile again. */
  refreshLogin: () => Promise<void>;
  /** The hub no longer accepts the login this page was opened with. */
  handleLoginChanged: () => Promise<void>;
  logOut: () => Promise<void>;
  /** Changes the language here and, if someone is logged in, in the account. */
  chooseLanguage: (language: Language) => Promise<void>;
}

const LoginContext = createContext<LoginContextContent | undefined>(undefined);

export function useLogin(): LoginContextContent {
  const context = useContext(LoginContext);
  if (!context) throw new Error("useLogin needs a LoginProvider");
  return context;
}

const hasLoginFailed = () =>
  new URLSearchParams(window.location.search).get("login") === "failed";

async function loadLogin(): Promise<Login> {
  try {
    const profile = await getProfile();
    return profile ? { state: "LOGGED_IN", profile } : { state: "LOGGED_OUT" };
  } catch {
    return { state: "UNREACHABLE" };
  }
}

export function LoginProvider({ children }: { children: ReactNode }) {
  const { language, setLanguage } = useLanguage();
  const [login, setLogin] = useState<Login>({ state: "LOADING" });
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState<LoginNotice | undefined>(() =>
    hasLoginFailed() ? "LOGIN_FAILED" : undefined,
  );

  /** Chosen before the hub said who is logged in. */
  const earlyChoice = useRef<Language>(undefined);

  function showLogin(newLogin: Login) {
    setLogin(newLogin);
    if (newLogin.state !== "LOGGED_IN") return;
    const { profile } = newLogin;
    // Usually the account decides. A new one takes over what the visitor saw.
    if (profile.language && !earlyChoice.current) {
      setLanguage(profile.language);
      return;
    }
    const newLanguage = earlyChoice.current ?? language;
    earlyChoice.current = undefined;
    void changeProfile(profile.csrf, { language: newLanguage }).catch(
      () => undefined,
    );
  }

  async function refreshLogin() {
    showLogin(await loadLogin());
  }

  useEffect(() => {
    // Reloading the page must not repeat the hint.
    if (hasLoginFailed()) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    void loadLogin().then(showLogin);
    // Only once, when the hub is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLoginChanged() {
    setNotice("LOGIN_CHANGED");
    await refreshLogin();
    setGeneration((current) => current + 1);
  }

  async function logOut() {
    if (login.state !== "LOGGED_IN") return;
    setNotice(undefined);
    // The next one on this device should not get the calls of this player.
    await disablePush(login.profile.csrf).catch(() => undefined);
    try {
      await logout(login.profile.csrf);
    } catch (error) {
      if (error instanceof HubError && error.code === "LOGOUT_INCOMPLETE") {
        setNotice("LOGOUT_INCOMPLETE");
      }
    }
    // Shows whether it worked, whatever the answer was.
    await refreshLogin();
  }

  async function chooseLanguage(newLanguage: Language) {
    setLanguage(newLanguage);
    if (login.state === "LOADING" || login.state === "UNREACHABLE") {
      earlyChoice.current = newLanguage;
    }
    if (login.state !== "LOGGED_IN") return;
    await changeProfile(login.profile.csrf, { language: newLanguage }).catch(
      // Still applies on this device.
      () => undefined,
    );
  }

  return (
    <LoginContext
      value={{
        login,
        notice,
        generation,
        refreshLogin,
        handleLoginChanged,
        logOut,
        chooseLanguage,
      }}
    >
      {children}
    </LoginContext>
  );
}
