import type { ReactNode } from "react";

import type { Profile, Role } from "../api/hub";
import { useTexts } from "../i18n/language";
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
  const texts = useTexts(loginTexts);
  // LoginGate has already sent everybody else to the login.
  if (login.state !== "LOGGED_IN") return null;
  if (role && !login.profile.roles.includes(role)) {
    return <p className="error">{texts.roleMissing}</p>;
  }
  return <div key={generation}>{children(login.profile)}</div>;
}
