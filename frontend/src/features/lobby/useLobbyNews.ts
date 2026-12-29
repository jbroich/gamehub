import { useState } from "react";

import type { LobbyDetails } from "../../api/hub";

export interface LobbyNews {
  about: "JOINED" | "LEFT" | "HOST" | "YOU_ARE_HOST" | "GAME";
  /** Of the member or of the game. */
  name: string;
  userId?: string;
}

const hasMember = (lobby: LobbyDetails, userId: string) =>
  lobby.members.some((member) => member.userId === userId);

/** Leaves out what happens all the time, like who is ready or connected. */
function findNews(before: LobbyDetails, now: LobbyDetails): LobbyNews[] {
  const news: LobbyNews[] = [];
  for (const { userId, displayName } of before.members) {
    if (!hasMember(now, userId))
      news.push({ about: "LEFT", name: displayName });
  }
  for (const { userId, displayName } of now.members) {
    if (!hasMember(before, userId)) {
      news.push({ about: "JOINED", name: displayName, userId });
    }
  }
  const hostBefore = before.members.find((member) => member.host);
  const hostNow = now.members.find((member) => member.host);
  if (hostNow && hostNow.userId !== hostBefore?.userId) {
    news.push({
      about: hostNow.you ? "YOU_ARE_HOST" : "HOST",
      name: hostNow.displayName,
    });
  }
  if (now.game.slug !== before.game.slug) {
    news.push({ about: "GAME", name: now.game.name });
  }
  return news;
}

/** What the player should know about the latest change worth mentioning. */
export function useLobbyNews(lobby: LobbyDetails): LobbyNews[] {
  const [previousLobby, setPreviousLobby] = useState(lobby);
  const [news, setNews] = useState<LobbyNews[]>([]);
  if (lobby !== previousLobby) {
    setPreviousLobby(lobby);
    const latestNews = findNews(previousLobby, lobby);
    if (latestNews.length > 0) setNews(latestNews);
  }
  return news;
}
