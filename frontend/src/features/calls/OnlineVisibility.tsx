import { changeOnlineVisibility, isShownAsOnline } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { SwitchPanel } from "../profile/SwitchPanel";
import { callTexts } from "./texts";

/** In the profile. Not everybody wants to be asked all the time. */
export function OnlineVisibility() {
  const texts = useTexts(callTexts);
  return (
    <SwitchPanel
      title={texts.visibilityTitle}
      label={texts.visible}
      hint={texts.visibleHint}
      load={isShownAsOnline}
      save={changeOnlineVisibility}
    />
  );
}
