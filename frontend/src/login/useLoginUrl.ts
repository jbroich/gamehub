import { useLocation } from "react-router";

import { createLoginUrl } from "../api/hub";
import { useLanguage } from "../i18n/language";

/** Where to log in from the current page, and back to it afterwards. */
export function useLoginUrl(): string {
  const { language } = useLanguage();
  const { pathname } = useLocation();
  // The login ends on the start page anyway.
  return createLoginUrl(language, pathname === "/" ? undefined : pathname);
}
