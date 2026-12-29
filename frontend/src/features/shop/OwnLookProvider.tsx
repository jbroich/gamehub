import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { getShop, type Look } from "../../api/hub";
import { useLogin } from "../../login/LoginProvider";

interface OwnLookContextContent {
  ownLook: Look;
  /** After it was changed in the hub. */
  setOwnLook: (look: Look) => void;
  /** Nothing until the hub answers. */
  balance: number | undefined;
  /** After something was bought or won. */
  refreshBalance: () => Promise<void>;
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
  const [balance, setBalance] = useState<number>();
  const isLoggedIn = login.state === "LOGGED_IN";

  useEffect(() => {
    if (!isLoggedIn) return;
    let isOutdated = false;
    getShop().then(
      (shop) => {
        if (isOutdated) return;
        setOwnLook(shop.look);
        setBalance(shop.balance);
      },
      // The plain one is good enough.
      () => undefined,
    );
    return () => {
      isOutdated = true;
    };
  }, [isLoggedIn, generation]);

  const refreshBalance = useCallback(async () => {
    try {
      setBalance((await getShop()).balance);
    } catch {
      // The next page load tries again.
    }
  }, []);

  return (
    <OwnLookContext value={{ ownLook, setOwnLook, balance, refreshBalance }}>
      {children}
    </OwnLookContext>
  );
}
