import type { ReactNode } from "react";

import { createLoginUrl, type Profile, type Role } from "../api/hub";
import { useLanguage, useTexts } from "../i18n/language";
import { LoadingMessage } from "../ui/states";
import { useLogin } from "./LoginProvider";
import { loginTexts } from "./texts";

/**
 * Shows a page only to players who may use it. This is for convenience, the
 * hub itself checks every request.
 */
export function RequireLogin({
  role,
  children,
}: {
  role?: Role;
  children: (profile: Profile) => ReactNode;
}) {
  const { login, generation } = useLogin();
  const { language } = useLanguage();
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
          <p>{texts.loginNeeded}</p>
          <a className="button primary" href={createLoginUrl(language)}>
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
