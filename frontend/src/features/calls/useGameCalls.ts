import { useEffect, useState } from "react";

import {
  createPlayerSocketUrl,
  type GameCall,
  type PlayerNews,
} from "../../api/hub";
import { keepConnected } from "../../api/keepConnected";

/**
 * Who calls the player into a lobby right now. Nobody has to know about an
 * interruption: without a connection, there is just nothing new.
 */
export function useGameCalls(): GameCall[] {
  const [calls, setCalls] = useState<GameCall[]>([]);

  useEffect(
    () =>
      keepConnected<PlayerNews>(createPlayerSocketUrl(), (news) =>
        setCalls(news.calls),
      ),
    [],
  );

  return calls;
}
