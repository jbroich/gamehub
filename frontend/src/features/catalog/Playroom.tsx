import { useEffect, useRef, useState } from "react";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import type { startScene } from "./scene/startScene";
import { catalogTexts } from "./texts";

const finishes = {
  violet: 0x8752fb,
  coral: 0xff4764,
  aqua: 0x00c3c0,
  blue: 0x367cf9,
};
type Finish = keyof typeof finishes;

export function Playroom() {
  const texts = useTexts(catalogTexts);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof startScene> | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [finish, setFinish] = useState<Finish>("violet");
  const [customizing, setCustomizing] = useState(false);

  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !window.WebGL2RenderingContext) return;
    let cancelled = false;
    // The static artwork stays visible if the browser blocks WebGL or the
    // player navigates away while the separate 3D bundle is loading.
    void import("./scene/startScene")
      .then(({ startScene }) => {
        if (!cancelled) scene.current = startScene(surface, setReady);
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, []);

  return (
    <div className={ready ? "playroom live" : "playroom"}>
      <canvas
        ref={canvas}
        tabIndex={ready ? 0 : -1}
        aria-hidden={!ready}
        aria-label={texts.controls}
      />

      {ready && (
        <div className="scene-controls">
          <button
            type="button"
            className="paint"
            title={texts.finish}
            aria-label={texts.finish}
            aria-expanded={customizing}
            onClick={() => setCustomizing(!customizing)}
          >
            <Icon name="palette" />
          </button>
          {customizing && (
            <>
              <div className="finishes" role="group" aria-label={texts.finish}>
                {(Object.keys(finishes) as Finish[]).map((color) => (
                  <button
                    type="button"
                    className={color}
                    key={color}
                    aria-pressed={finish === color}
                    aria-label={texts.finishes[color]}
                    title={texts.finishes[color]}
                    onClick={() => {
                      scene.current?.setFinish(finishes[color]);
                      setFinish(color);
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label={texts.spin}
                title={texts.spin}
                onClick={() => scene.current?.spin()}
              >
                <Icon name="spin" />
                360°
              </button>
            </>
          )}
          <button
            type="button"
            className="pause"
            aria-label={paused ? texts.resume : texts.pause}
            title={paused ? texts.resume : texts.pause}
            onClick={() => {
              scene.current?.setPaused(!paused);
              setPaused(!paused);
            }}
          >
            <Icon name={paused ? "play" : "pause"} />
          </button>
        </div>
      )}
    </div>
  );
}
