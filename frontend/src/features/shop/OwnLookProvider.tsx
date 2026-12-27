import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { getOwnLook, type Look } from "../../api/hub";
import { useLogin } from "../../login/LoginProvider";

interface OwnLookContextContent {
  ownLook: Look;
  /** After it was changed in the hub. */
  setOwnLook: (look: Look) => void;
}

const OwnLookContext = createContext<OwnLookContextContent | undefined>(
  undefined,
);

export function useOwnLook(): OwnLookContextContent {
  const context = useContext(OwnLookContext);
  if (!context) throw new Error("useOwnLook needs an OwnLookProvider");
  return context;
}

/** So that the header changes together with the shop. */
export function OwnLookProvider({ children }: { children: ReactNode }) {
  const { login, generation } = useLogin();
  const [ownLook, setOwnLook] = useState<Look>({});
  const isLoggedIn = login.state === "LOGGED_IN";

  useEffect(() => {
    if (!isLoggedIn) return;
    let isOutdated = false;
    getOwnLook().then(
      (look) => {
        if (!isOutdated) setOwnLook(look);
      },
      // The plain one is good enough.
      () => undefined,
    );
    return () => {
      isOutdated = true;
    };
  }, [isLoggedIn, generation]);

  return (
    <OwnLookContext value={{ ownLook, setOwnLook }}>{children}</OwnLookContext>
  );
}
