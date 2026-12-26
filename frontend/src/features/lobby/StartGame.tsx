import { useState } from "react";

import { startGame, type LobbyDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { isReadyToStart } from "./LobbyStatus";
import { playTexts } from "./playTexts";

/** Only for the host. What is still missing is said by the status above. */
export function StartGame({
  lobby,
  isInterrupted,
}: {
  lobby: LobbyDetails;
  isInterrupted: boolean;
}) {
  const texts = useTexts(playTexts);
  const { isRunning, error, run } = useAction();
  const [isStarted, setIsStarted] = useState(false);

  async function start() {
    setIsStarted(false);
    if (await run((csrf) => startGame(csrf, lobby.id))) setIsStarted(true);
  }

  if (lobby.status === "IN_GAME") {
    const isStarting = lobby.session?.status === "STARTING";
    return (
      <ChangeResult>{isStarted && isStarting && texts.started}</ChangeResult>
    );
  }
  return (
    <>
      <ChangeResult error={error} />
      <button
        type="button"
        className="primary"
        aria-describedby="lobby-status"
        disabled={isRunning || isInterrupted || !isReadyToStart(lobby)}
        onClick={() => void start()}
      >
        {texts.start}
      </button>
    </>
  );
}
