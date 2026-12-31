import type { ArcadeGesture } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon, type IconName } from "../../ui/Icon";
import { arcadeTexts } from "./texts";

const gestures = [
  { gesture: "WAVE", icon: "hand", key: "1" },
  { gesture: "DANCE", icon: "note", key: "2" },
  { gesture: "LAUGH", icon: "laugh", key: "3" },
  { gesture: "JUMP", icon: "up", key: "␣" },
] as const satisfies readonly {
  gesture: ArcadeGesture;
  icon: IconName;
  key: string;
}[];

/** What the robot can do, for everybody without a keyboard. */
export function ArcadeActions({
  onGesture,
}: {
  onGesture: (gesture: ArcadeGesture) => void;
}) {
  const texts = useTexts(arcadeTexts);
  return gestures.map(({ gesture, icon, key }) => (
    <button
      key={gesture}
      type="button"
      className="arcade-action"
      data-gesture={gesture}
      aria-label={texts.gestures[gesture]}
      title={texts.gestures[gesture]}
      onClick={() => onGesture(gesture)}
    >
      <Icon name={icon} />
      <kbd aria-hidden="true">{key}</kbd>
    </button>
  ));
}
