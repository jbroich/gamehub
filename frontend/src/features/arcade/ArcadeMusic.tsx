import { useEffect, useRef, useState } from "react";

import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { arcadeTexts } from "./texts";

/** Whoever adds the music needs no other change, see music/README.md. */
const [ownMusicUrl] = Object.values(
  import.meta.glob<string>("./music/*.{mp3,ogg,m4a}", {
    eager: true,
    query: "?url",
    import: "default",
  }),
);

const storageKey = "gamehub.arcade-music";
const volume = 0.35;

function wasTurnedOff(): boolean {
  try {
    return window.localStorage.getItem(storageKey) === "off";
  } catch {
    // Private browsing can block storage.
    return false;
  }
}

/** Plays in the background, and says so with a button that stops it. */
export function ArcadeMusic({ musicUrl = ownMusicUrl }: { musicUrl?: string }) {
  const texts = useTexts(arcadeTexts);
  const audio = useRef<HTMLAudioElement>(null);
  const [isOn, setIsOn] = useState(() => !wasTurnedOff());

  useEffect(() => {
    const player = audio.current;
    if (!player || !isOn) return;
    player.volume = volume;
    const play = () => {
      if (document.hidden) player.pause();
      // Browsers refuse it until the player has done something on the page.
      else void player.play().catch(() => undefined);
    };
    play();
    const occasions = ["pointerdown", "keydown", "visibilitychange"] as const;
    for (const occasion of occasions) {
      document.addEventListener(occasion, play);
    }
    return () => {
      for (const occasion of occasions) {
        document.removeEventListener(occasion, play);
      }
      player.pause();
    };
  }, [isOn, musicUrl]);

  function toggle() {
    setIsOn(!isOn);
    try {
      window.localStorage.setItem(storageKey, isOn ? "off" : "on");
    } catch {
      // It still works until the page closes.
    }
  }

  if (musicUrl === undefined) return null;
  return (
    <>
      {/* Whoever turned it off should not pay for loading it. */}
      <audio ref={audio} src={musicUrl} loop preload={isOn ? "auto" : "none"} />
      <button
        type="button"
        className="arcade-action"
        aria-label={texts.music}
        aria-pressed={isOn}
        title={texts.music}
        onClick={toggle}
      >
        <Icon name={isOn ? "sound" : "silence"} />
      </button>
    </>
  );
}
