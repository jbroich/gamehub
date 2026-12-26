import { useState } from "react";

import {
  changeDisplayName,
  deleteLoginUrl,
  deleteProfile,
  HubError,
  type Profile,
} from "../../api/hub";

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
  /** The login this page was opened with is no longer valid. */
  onLoginChanged: () => Promise<void>;
  leaveTo: (address: string) => void;
}

/** Trying again could then affect the account of someone else. */
function isLoginChanged(error: unknown): boolean {
  return (
    error instanceof HubError &&
    ["UNAUTHENTICATED", "CSRF_TOKEN_INVALID"].includes(error.code)
  );
}

export function ProfileSection(props: Props) {
  return (
    <section aria-labelledby="profile-title">
      <h2 id="profile-title">Profile</h2>
      <DisplayNameForm {...props} />
      <DeleteAccount {...props} />
    </section>
  );
}

function DisplayNameForm({ profile, refresh, onLoginChanged }: Props) {
  const [name, setName] = useState(profile.displayName);
  const [state, setState] = useState<
    "IDLE" | "SAVING" | "SAVED" | "INVALID" | "FAILED"
  >("IDLE");

  async function save() {
    setState("SAVING");
    try {
      await changeDisplayName(profile.csrf, name);
      await refresh();
      setState("SAVED");
    } catch (error) {
      if (isLoginChanged(error)) return onLoginChanged();
      const invalid =
        error instanceof HubError && error.code === "DISPLAY_NAME_INVALID";
      setState(invalid ? "INVALID" : "FAILED");
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label htmlFor="display-name">Display name</label>
      <div className="row">
        <input
          id="display-name"
          autoComplete="nickname"
          value={name}
          aria-invalid={state === "INVALID"}
          aria-describedby={
            state === "INVALID" ? "name-hint name-error" : "name-hint"
          }
          onChange={(event) => {
            setName(event.target.value);
            setState("IDLE");
          }}
        />
        <button type="submit" disabled={state === "SAVING"}>
          Save
        </button>
      </div>
      <p id="name-hint">
        Other players see this name. You log in with your username.
      </p>
      {state === "SAVED" && <p role="status">Saved</p>}
      {state === "INVALID" && (
        <p id="name-error" className="error" role="alert">
          A display name has 2 to 20 characters and contains at least one letter
          or digit.
        </p>
      )}
      {state === "FAILED" && (
        <p className="error" role="alert">
          The name was not saved. Please try again.
        </p>
      )}
    </form>
  );
}

function DeleteAccount({ profile, onLoginChanged, leaveTo }: Props) {
  const [state, setState] = useState<
    "IDLE" | "CONFIRMING" | "DELETING" | "FAILED"
  >("IDLE");

  async function deleteAccount() {
    setState("DELETING");
    try {
      await deleteProfile(profile.csrf);
      leaveTo(deleteLoginUrl);
    } catch (error) {
      if (isLoginChanged(error)) return onLoginChanged();
      setState("FAILED");
    }
  }

  return (
    <div className="delete-account">
      <h3>Delete account</h3>
      {state === "FAILED" && (
        <p className="error" role="alert">
          Your account was not deleted. Please try again.
        </p>
      )}
      {state === "CONFIRMING" || state === "DELETING" ? (
        <>
          {/* Not the button, or holding Enter would confirm right away. */}
          <p ref={(text) => text?.focus()} tabIndex={-1}>
            Your profile is deleted right away. The login service then asks you
            to confirm that your login is deleted as well. This cannot be
            undone.
          </p>
          <div className="row">
            <button
              type="button"
              className="danger"
              disabled={state === "DELETING"}
              onClick={() => void deleteAccount()}
            >
              Delete permanently
            </button>
            <button
              type="button"
              disabled={state === "DELETING"}
              onClick={() => setState("IDLE")}
            >
              Keep account
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={() => setState("CONFIRMING")}>
          Delete account
        </button>
      )}
    </div>
  );
}
