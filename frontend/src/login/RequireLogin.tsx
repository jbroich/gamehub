import type { ReactNode } from "react";

import type { Profile, Role } from "../api/hub";
import { useTexts } from "../i18n/language";
import { LoadingMessage } from "../ui/states";
import { useLogin } from "./LoginProvider";
import { loginTexts } from "./texts";
import { useLoginUrl } from "./useLoginUrl";

/**
 * Shows a page only to players who may use it. This is for convenience, the
 * hub itself checks every request.
 */
export function RequireLogin({
  role,
  explanation,
  children,
}: {
  role?: Role;
  /** Why visitors have to log in here, if it is about more than a page. */
  explanation?: string;
  children: (profile: Profile) => ReactNode;
}) {
  const { login, generation } = useLogin();
  const loginUrl = useLoginUrl();
  const texts = useTexts(loginTexts);

  switch (login.state) {
    case "LOADING":
      return <LoadingMessage />;
    case "UNREACHABLE":
      // The layout explains it above every page.
      return null;
    case "LOGGED_OUT":
      return (
        <div className="empty">
          <p>{explanation ?? texts.loginNeeded}</p>
          <a className="button primary" href={loginUrl}>
            {texts.logIn}
          </a>
        </div>
      );
    case "LOGGED_IN":
      if (role && !login.profile.roles.includes(role)) {
        return <p className="error">{texts.roleMissing}</p>;
      }
      return <div key={generation}>{children(login.profile)}</div>;
  }
}
