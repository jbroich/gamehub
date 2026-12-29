import { useState } from "react";
import { Link } from "react-router";

import {
  changeProfile,
  createDeleteLoginUrl,
  deleteProfile,
  type Language,
  type Profile,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { RequireLogin } from "../../login/RequireLogin";
import { useAction } from "../../login/useAction";
import { useOwnLook } from "../shop/OwnLookProvider";
import { PlayerScene } from "../shop/PlayerLane";
import { PlayerName, PlayerTitle } from "../shop/PlayerLook";
import { Icon } from "../../ui/Icon";
import { Confirmation } from "../../ui/Confirmation";
import { ErrorMessage } from "../../ui/states";
import { commonTexts } from "../../ui/texts";
import { PushChoice } from "../calls/PushChoice";
import { OnlineVisibility } from "../calls/OnlineVisibility";
import { VisibilityChoice } from "../leaderboard/VisibilityChoice";
import { ShowcaseSettings } from "./Showcase";
import "./profile.css";
import { profileTexts } from "./texts";

export function ProfilePage({
  leaveTo,
}: {
  leaveTo: (address: string) => void;
}) {
  const texts = useTexts(profileTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin>
        {(profile) => (
          <>
            <OwnCard profile={profile} />
            <div className="heading">
              <h2>{texts.settings}</h2>
            </div>
            <div className="settings">
              <DisplayNameForm profile={profile} />
              <LanguageChoice />
              <PushChoice />
              <OnlineVisibility />
              <VisibilityChoice />
              <ShowcaseSettings />
              <DeleteAccount leaveTo={leaveTo} />
            </div>
          </>
        )}
      </RequireLogin>
    </>
  );
}

/** How others see the player. */
function OwnCard({ profile }: { profile: Profile }) {
  const texts = useTexts(profileTexts);
  const { ownLook } = useOwnLook();
  return (
    <section className="own-card">
      <PlayerScene look={ownLook} />
      <div>
        <PlayerTitle look={ownLook} />
        <p>
          <PlayerName name={profile.displayName} look={ownLook} />
        </p>
        <Link className="button" to="/shop">
          <Icon name="wrench" />
          {texts.changeLook}
        </Link>
      </div>
    </section>
  );
}

function DisplayNameForm({ profile }: { profile: Profile }) {
  const texts = useTexts(profileTexts);
  const common = useTexts(commonTexts);
  const { refreshLogin } = useLogin();
  const { isRunning, error, run, clearError } = useAction();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [isSaved, setIsSaved] = useState(false);

  async function save() {
    if (!(await run((csrf) => changeProfile(csrf, { displayName })))) return;
    await refreshLogin();
    setIsSaved(true);
  }

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label htmlFor="display-name">{texts.displayName}</label>
      <div className="row">
        <input
          id="display-name"
          autoComplete="nickname"
          value={displayName}
          aria-invalid={error !== undefined}
          aria-describedby={error ? "name-hint name-error" : "name-hint"}
          onChange={(event) => {
            setDisplayName(event.target.value);
            setIsSaved(false);
            clearError();
          }}
        />
        <button type="submit" disabled={isRunning}>
          {common.save}
        </button>
      </div>
      <p id="name-hint" className="muted">
        {texts.nameHint}
      </p>
      {isSaved && <p role="status">{common.saved}</p>}
      {error && <ErrorMessage id="name-error" error={error} />}
    </form>
  );
}

function LanguageChoice() {
  const texts = useTexts(profileTexts);
  const { language } = useLanguage();
  const { chooseLanguage } = useLogin();
  return (
    <div className="panel">
      <label htmlFor="language">{texts.language}</label>
      <select
        id="language"
        value={language}
        aria-describedby="language-hint"
        onChange={(event) =>
          void chooseLanguage(event.target.value as Language)
        }
      >
        <option value="DE" lang="de">
          Deutsch
        </option>
        <option value="EN" lang="en">
          English
        </option>
      </select>
      <p id="language-hint" className="muted">
        {texts.languageHint}
      </p>
    </div>
  );
}

function DeleteAccount({ leaveTo }: { leaveTo: (address: string) => void }) {
  const texts = useTexts(profileTexts);
  const { language } = useLanguage();
  const { isRunning, error, run } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);

  async function deleteAccount() {
    if (await run(deleteProfile)) leaveTo(createDeleteLoginUrl(language));
    else setIsConfirming(false);
  }

  return (
    <div className="panel">
      <h2>{texts.deleteTitle}</h2>
      {error && <ErrorMessage error={error} />}
      {isConfirming ? (
        <Confirmation
          confirmLabel={texts.deletePermanently}
          cancelLabel={texts.keepAccount}
          isRunning={isRunning}
          onConfirm={() => void deleteAccount()}
          onCancel={() => setIsConfirming(false)}
        >
          {texts.deleteWarning}
        </Confirmation>
      ) : (
        <button type="button" onClick={() => setIsConfirming(true)}>
          {texts.deleteAccount}
        </button>
      )}
    </div>
  );
}
