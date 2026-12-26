import { useEffect, useState } from "react";

import {
  getProfile,
  HubError,
  loginUrl,
  logout,
  type Profile,
} from "./api/hub";
import { ProfileSection } from "./features/profile/ProfileSection";

type Login =
  | { state: "LOADING" }
  | { state: "UNREACHABLE" }
  | { state: "LOGGED_OUT" }
  | { state: "LOGGED_IN"; profile: Profile };

const loginFailed = "The login did not work. Please try again.";
const logoutIncomplete =
  "You are logged out of the GameHub, but the login service did not answer. " +
  "Close all windows of this browser if others use it as well.";

const hasLoginFailed = () =>
  new URLSearchParams(window.location.search).get("login") === "failed";

const loginChanged =
  "Your login has changed in the meantime. Nothing was saved or deleted.";

async function loadLogin(): Promise<Login> {
  try {
    const profile = await getProfile();
    return profile ? { state: "LOGGED_IN", profile } : { state: "LOGGED_OUT" };
  } catch {
    return { state: "UNREACHABLE" };
  }
}

export function App({
  leaveTo = (address) => window.location.assign(address),
}: {
  leaveTo?: (address: string) => void;
}) {
  const [login, setLogin] = useState<Login>({ state: "LOADING" });
  /** Changes with the login, so that no form keeps input from the old one. */
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState(() =>
    hasLoginFailed() ? loginFailed : undefined,
  );

  async function refresh() {
    setLogin(await loadLogin());
  }

  useEffect(() => {
    // Reloading the page must not repeat the hint.
    if (hasLoginFailed()) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    void loadLogin().then(setLogin);
  }, []);

  /** For example because someone else logged in on another tab. */
  async function handleLoginChanged() {
    setNotice(loginChanged);
    await refresh();
    setGeneration((current) => current + 1);
  }

  async function handleLogout(profile: Profile) {
    setNotice(undefined);
    try {
      await logout(profile.csrf);
    } catch (error) {
      if (error instanceof HubError && error.code === "LOGOUT_INCOMPLETE") {
        setNotice(logoutIncomplete);
      }
    }
    // Shows whether it worked, whatever the answer was.
    await refresh();
  }

  return (
    <div className="page">
      <header className="header">
        <h1>GameHub</h1>
        {login.state === "LOGGED_IN" && (
          <div className="login">
            <strong>{login.profile.displayName}</strong>
            <button
              type="button"
              onClick={() => void handleLogout(login.profile)}
            >
              Log out
            </button>
          </div>
        )}
        {login.state === "LOGGED_OUT" && (
          <a className="button" href={loginUrl}>
            Log in or register
          </a>
        )}
      </header>
      <main>
        {notice && (
          <p className="error" role="alert">
            {notice}
          </p>
        )}
        {login.state === "LOADING" && <p role="status">Loading…</p>}
        {login.state === "UNREACHABLE" && (
          <>
            <p className="error" role="alert">
              The GameHub cannot be reached at the moment.
            </p>
            <button type="button" onClick={() => void refresh()}>
              Try again
            </button>
          </>
        )}
        {(login.state === "LOGGED_OUT" || login.state === "LOGGED_IN") && (
          <p>The game catalog is coming soon.</p>
        )}
        {login.state === "LOGGED_IN" && (
          <ProfileSection
            key={generation}
            profile={login.profile}
            refresh={refresh}
            onLoginChanged={handleLoginChanged}
            leaveTo={leaveTo}
          />
        )}
      </main>
    </div>
  );
}
