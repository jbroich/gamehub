import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { createPlayerSocketUrl, type PlayerNews } from "../../api/hub";
import { keepConnected } from "../../api/keepConnected";
import { useLogin } from "../../login/LoginProvider";

interface PlayerNewsContextContent {
  /** Nothing until the hub answers. */
  news: PlayerNews | undefined;
  /** The news may be outdated, or there have never been any. */
  isInterrupted: boolean;
}

const nothingYet: PlayerNewsContextContent = {
  news: undefined,
  isInterrupted: false,
};

const PlayerNewsContext = createContext<PlayerNewsContextContent | undefined>(
  undefined,
);

export function usePlayerNews(): PlayerNewsContextContent {
  const context = useContext(PlayerNewsContext);
  if (!context) throw new Error("usePlayerNews needs a PlayerNewsProvider");
  return context;
}

/** Whom the player is friends with, for marking them in lists. */
export function useFriends() {
  const friends = usePlayerNews().news?.friends.friends;
  return {
    isFriend: useCallback(
      (userId: string) => !!friends?.some((friend) => friend.userId === userId),
      [friends],
    ),
  };
}

/**
 * Keeps the connection that every page has: who calls the player into a lobby,
 * and which friends are online. It also tells the hub that the player is here.
 */
export function PlayerNewsProvider({ children }: { children: ReactNode }) {
  const { login, generation } = useLogin();
  const [content, setContent] = useState(nothingYet);
  const isLoggedIn = login.state === "LOGGED_IN";

  useEffect(() => {
    if (!isLoggedIn) return;
    const disconnect = keepConnected<PlayerNews>(
      createPlayerSocketUrl(),
      (news) => setContent({ news, isInterrupted: false }),
      () => setContent((current) => ({ ...current, isInterrupted: true })),
    );
    return () => {
      disconnect();
      // The next one to log in may be somebody else.
      setContent(nothingYet);
    };
  }, [isLoggedIn, generation]);

  return <PlayerNewsContext value={content}>{children}</PlayerNewsContext>;
}
