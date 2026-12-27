import { useCallback, useState } from "react";
import { useLocation } from "react-router";

import {
  checkInvitation,
  createLoginUrl,
  HubError,
  redeemInvitation,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { loginTexts } from "../../login/texts";
import { focusOnce } from "../../ui/Confirmation";
import { ErrorMessage, LoadedContent, LoadingMessage } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import {
  NewPasswordFields,
  type NewPassword,
} from "../accounts/NewPasswordFields";
import { invitationTexts } from "./texts";

/** Where the link of an invitation leads. The code is behind the #. */
export function InvitationPage() {
  const texts = useTexts(invitationTexts);
  const { login } = useLogin();
  const code = useLocation().hash.slice(1);
  return (
    <>
      <h1>{texts.title}</h1>
      <div className="narrow">
        {login.state === "LOADING" && <LoadingMessage />}
        {login.state === "LOGGED_IN" && (
          <p className="panel">
            {texts.alreadyLoggedIn(login.profile.displayName)}
          </p>
        )}
        {login.state === "LOGGED_OUT" && <Invitation key={code} code={code} />}
      </div>
    </>
  );
}

function Invitation({ code }: { code: string }) {
  const check = useLoading(useCallback(() => checkInvitation(code), [code]));
  const [createdUsername, setCreatedUsername] = useState<string>();
  if (createdUsername !== undefined) {
    return <AccountReady username={createdUsername} />;
  }
  return (
    <LoadedContent {...check}>
      {() => <AccountForm code={code} onCreated={setCreatedUsername} />}
    </LoadedContent>
  );
}

function AccountForm({
  code,
  onCreated,
}: {
  code: string;
  onCreated: (username: string) => void;
}) {
  const texts = useTexts(invitationTexts);
  const [username, setUsername] = useState("");
  const [newPassword, setNewPassword] = useState<NewPassword>({
    password: "",
    repeated: "",
  });
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<HubError>();
  const isUsernameWrong = error?.code.startsWith("USERNAME_") ?? false;
  const isPasswordWrong = error?.code.startsWith("PASSWORD") ?? false;

  async function create() {
    const { password, repeated } = newPassword;
    if (password !== repeated) {
      setError(new HubError("PASSWORDS_DIFFERENT"));
      return;
    }
    setIsRunning(true);
    setError(undefined);
    try {
      await redeemInvitation({ code, username, password });
      onCreated(username.trim());
    } catch (caughtError) {
      setError(
        caughtError instanceof HubError
          ? caughtError
          : new HubError("UNREACHABLE"),
      );
      setIsRunning(false);
    }
  }

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <p>{texts.explanation}</p>
      <label htmlFor="username">{texts.username}</label>
      <input
        id="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={username}
        aria-invalid={isUsernameWrong}
        aria-describedby={
          isUsernameWrong ? "username-hint account-error" : "username-hint"
        }
        onChange={(event) => setUsername(event.target.value)}
      />
      <p id="username-hint" className="muted">
        {texts.usernameHint}
      </p>
      <NewPasswordFields
        newPassword={newPassword}
        errorId={isPasswordWrong ? "account-error" : undefined}
        onChange={setNewPassword}
      />
      {error && <ErrorMessage id="account-error" error={error} />}
      <div className="row">
        <button type="submit" className="primary" disabled={isRunning}>
          {texts.create}
        </button>
      </div>
    </form>
  );
}

function AccountReady({ username }: { username: string }) {
  const texts = useTexts(invitationTexts);
  const { language } = useLanguage();
  return (
    <div className="panel">
      <h2 ref={focusOnce} tabIndex={-1}>
        {texts.doneTitle}
      </h2>
      <p>{texts.done(username)}</p>
      <a className="button primary" href={createLoginUrl(language)}>
        {useTexts(loginTexts).logIn}
      </a>
    </div>
  );
}
