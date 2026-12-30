import { useEffect } from "react";
import { Outlet } from "react-router";

import { HubError } from "../api/hub";
import { useTexts } from "../i18n/language";
import { ErrorMessage, LoadingMessage } from "../ui/states";
import { commonTexts } from "../ui/texts";
import { useLogin } from "./LoginProvider";
import { loginTexts } from "./texts";
import { useLoginUrl } from "./useLoginUrl";

/**
 * Shows the hub only to players. Everybody else gets to the login right away
 * and sees nothing before, see ADR 036. The hub itself refuses their requests.
 */
export function LoginGate({
  replacePage,
}: {
  /** Opens an address without leaving this page in the history. */
  replacePage: (address: string) => void;
}) {
  const { login, notice, refreshLogin } = useLogin();
  const loginUrl = useLoginUrl();
  const texts = useTexts(loginTexts);
  const common = useTexts(commonTexts);

  // A notice has to be read first. If the login failed, or the login service
  // did not end it, going there again could also come back forever.
  const hasToLogIn = login.state === "LOGGED_OUT" && !notice;
  useEffect(() => {
    if (hasToLogIn) replacePage(loginUrl);
  }, [hasToLogIn, loginUrl, replacePage]);

  switch (login.state) {
    case "LOGGED_IN":
      return <Outlet />;
    case "LOADING":
      return (
        <main className="gate">
          <LoadingMessage />
        </main>
      );
    case "UNREACHABLE":
      return (
        <main className="gate">
          <ErrorMessage error={new HubError("UNREACHABLE")} />
          <button type="button" onClick={() => void refreshLogin()}>
            {common.tryAgain}
          </button>
        </main>
      );
    case "LOGGED_OUT":
      return (
        <main className="gate">
          {notice && (
            <p className="error" role="alert">
              {texts[notice]}
            </p>
          )}
          {/* Also if the browser does not go there on its own. */}
          <a className="button primary" href={loginUrl}>
            {texts.logIn}
          </a>
        </main>
      );
  }
}
