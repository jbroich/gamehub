import { useCallback, useState } from "react";
import { useLocation } from "react-router";

import {
  changePassword,
  checkPasswordLink,
  createLoginUrl,
  HubError,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { loginTexts } from "../../login/texts";
import { focusOnce } from "../../ui/Confirmation";
import { ErrorMessage, LoadedContent, LoadingMessage } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { NewPasswordFields, type NewPassword } from "./NewPasswordFields";
import { passwordPageTexts } from "./texts";

/** Where the link for a new password leads. The code is behind the #. */
export function PasswordPage() {
  const texts = useTexts(passwordPageTexts);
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
        {login.state === "LOGGED_OUT" && (
          <PasswordReset key={code} code={code} />
        )}
      </div>
    </>
  );
}

function PasswordReset({ code }: { code: string }) {
  const check = useLoading(useCallback(() => checkPasswordLink(code), [code]));
  const [isDone, setIsDone] = useState(false);
  if (isDone) return <PasswordChanged />;
  return (
    <LoadedContent {...check}>
      {(username) => (
        <PasswordForm
          code={code}
          username={username}
          onDone={() => setIsDone(true)}
        />
      )}
    </LoadedContent>
  );
}

function PasswordForm({
  code,
  username,
  onDone,
}: {
  code: string;
  username: string;
  onDone: () => void;
}) {
  const texts = useTexts(passwordPageTexts);
  const [newPassword, setNewPassword] = useState<NewPassword>({
    password: "",
    repeated: "",
  });
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<HubError>();
  const isPasswordWrong =
    error !== undefined &&
    ["PASSWORD_INVALID", "PASSWORDS_DIFFERENT"].includes(error.code);

  async function save() {
    if (newPassword.password !== newPassword.repeated) {
      setError(new HubError("PASSWORDS_DIFFERENT"));
      return;
    }
    setIsRunning(true);
    setError(undefined);
    try {
      await changePassword({ code, password: newPassword.password });
      onDone();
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
        void save();
      }}
    >
      <p>{texts.explanation(username)}</p>
      {/* So that password managers know which entry to change. */}
      <input
        type="text"
        autoComplete="username"
        value={username}
        readOnly
        hidden
      />
      <NewPasswordFields
        newPassword={newPassword}
        errorId={isPasswordWrong ? "password-error" : undefined}
        onChange={setNewPassword}
      />
      {error && <ErrorMessage id="password-error" error={error} />}
      <div className="row">
        <button type="submit" className="primary" disabled={isRunning}>
          {texts.save}
        </button>
      </div>
    </form>
  );
}

function PasswordChanged() {
  const texts = useTexts(passwordPageTexts);
  const { language } = useLanguage();
  return (
    <div className="panel">
      <h2 ref={focusOnce} tabIndex={-1}>
        {texts.doneTitle}
      </h2>
      <p>{texts.done}</p>
      <a className="button primary" href={createLoginUrl(language)}>
        {useTexts(loginTexts).logIn}
      </a>
    </div>
  );
}
