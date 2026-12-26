import type { ReactNode } from "react";

import { createLoginUrl, HubError, type Profile, type Role } from "../api/hub";
import { useLanguage, useTexts } from "../i18n/language";
import { ErrorMessage, LoadingMessage } from "../ui/states";
import { commonTexts } from "../ui/texts";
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
  const { login, generation, refreshLogin } = useLogin();
  const { language } = useLanguage();
  const texts = useTexts(loginTexts);
  const common = useTexts(commonTexts);

  switch (login.state) {
    case "LOADING":
      return <LoadingMessage />;
    case "UNREACHABLE":
      return (
        <>
          <ErrorMessage error={new HubError("UNREACHABLE")} />
          <button type="button" onClick={() => void refreshLogin()}>
            {common.tryAgain}
          </button>
        </>
      );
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
