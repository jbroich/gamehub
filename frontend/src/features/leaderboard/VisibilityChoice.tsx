import { changeVisibility, isShownInLeaderboards } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { SwitchPanel } from "../profile/SwitchPanel";
import { leaderboardTexts } from "./texts";

/** In the profile. Not everybody likes to be compared. */
export function VisibilityChoice() {
  const texts = useTexts(leaderboardTexts);
  return (
    <SwitchPanel
      title={texts.title}
      label={texts.visibility}
      hint={texts.visibilityHint}
      load={isShownInLeaderboards}
      save={changeVisibility}
    />
  );
}
