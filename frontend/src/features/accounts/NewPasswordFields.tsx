import { defineTexts, useTexts } from "../../i18n/language";

const passwordTexts = defineTexts(
  {
    password: "Passwort",
    hint: "Mindestens 8 Zeichen. Merk es dir gut: Wir fragen nicht nach einer E-Mail-Adresse, deshalb kann nur ein Admin dir ein neues ermöglichen.",
    repeated: "Passwort wiederholen",
  },
  {
    password: "Password",
    hint: "At least 8 characters. Remember it well: we do not ask for an email address, so only an admin can help you to a new one.",
    repeated: "Repeat password",
  },
);

export interface NewPassword {
  password: string;
  /** Without an email address, a typing error would lock the player out. */
  repeated: string;
}

export function NewPasswordFields({
  newPassword,
  errorId,
  onChange,
}: {
  newPassword: NewPassword;
  /** The message about what is wrong with the password, if there is one. */
  errorId: string | undefined;
  onChange: (newPassword: NewPassword) => void;
}) {
  const texts = useTexts(passwordTexts);
  return (
    <>
      <label htmlFor="password">{texts.password}</label>
      <input
        id="password"
        type="password"
        autoComplete="new-password"
        required
        value={newPassword.password}
        aria-invalid={errorId !== undefined}
        aria-describedby={
          errorId === undefined ? "password-hint" : `password-hint ${errorId}`
        }
        onChange={(event) =>
          onChange({ ...newPassword, password: event.target.value })
        }
      />
      <p id="password-hint" className="muted">
        {texts.hint}
      </p>
      <label htmlFor="repeated-password">{texts.repeated}</label>
      <input
        id="repeated-password"
        type="password"
        autoComplete="new-password"
        required
        value={newPassword.repeated}
        onChange={(event) =>
          onChange({ ...newPassword, repeated: event.target.value })
        }
      />
    </>
  );
}
