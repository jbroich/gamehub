import { useTexts } from "../../i18n/language";
import { SwitchPanel } from "../profile/SwitchPanel";
import { disablePush, enablePush, getPushSupport, isPushEnabled } from "./push";
import { callTexts } from "./texts";

/** In the profile. Only for the browser in which it is shown. */
export function PushChoice() {
  const texts = useTexts(callTexts);
  const support = getPushSupport();
  if (support !== "SUPPORTED") {
    return (
      <div className="panel">
        <h2>{texts.pushTitle}</h2>
        <p>{texts[support]}</p>
      </div>
    );
  }
  return (
    <SwitchPanel
      title={texts.pushTitle}
      label={texts.push}
      hint={texts.pushHint}
      load={isPushEnabled}
      save={(csrf, isOn) => (isOn ? enablePush(csrf) : disablePush(csrf))}
    />
  );
}
