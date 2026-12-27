import { defineTexts } from "../../i18n/language";

export const accountsTexts = defineTexts(
  {
    title: "Konten",
    username: "Benutzername",
    displayName: "Anzeigename",
    neverLoggedIn: "Noch nie angemeldet",
    you: "du",
    disabled: "Gesperrt",
    actions: "Aktionen",
    changeRole: "Rolle ändern",
    ownRole: "Deine Rolle kann nur ein anderer Admin ändern.",
    newRole: (username: string) => `Neue Rolle für ${username}`,
    newPassword: "Passwort zurücksetzen",
    linkReady: (username: string) =>
      `Der Link für ${username} steht unten in der Liste.`,
    passwordLink: (username: string) =>
      `Link für ein neues Passwort von ${username}`,
    passwordLinkHint:
      "Schick ihn direkt an die Person, er wird nur dieses eine Mal angezeigt. Er gilt einmal und einen Tag lang. Bis dahin bleibt das alte Passwort gültig, danach werden alle Geräte abgemeldet.",
    save: "Speichern",
    cancel: "Abbrechen",
    done: (username: string, role: string) =>
      `${username} ist jetzt ${role}. Das gilt spätestens in einer Minute.`,
  },
  {
    title: "Accounts",
    username: "Username",
    displayName: "Display name",
    neverLoggedIn: "Never logged in",
    you: "you",
    disabled: "Disabled",
    actions: "Actions",
    changeRole: "Change role",
    ownRole: "Only another admin can change your role.",
    newRole: (username: string) => `New role for ${username}`,
    newPassword: "Reset password",
    linkReady: (username: string) =>
      `The link for ${username} is below in the list.`,
    passwordLink: (username: string) =>
      `Link for a new password of ${username}`,
    passwordLinkHint:
      "Send it to the person directly, it is only shown this once. It works once and for one day. Until then, the old password stays valid. Afterwards, all devices are logged out.",
    save: "Save",
    cancel: "Cancel",
    done: (username: string, role: string) =>
      `${username} is now: ${role}. This applies within a minute.`,
  },
);

/** For the person who forgot their password. */
export const passwordPageTexts = defineTexts(
  {
    title: "Neues Passwort",
    explanation: (username: string) =>
      `Such dir ein neues Passwort für dein Konto ${username} aus.`,
    save: "Passwort speichern",
    doneTitle: "Dein neues Passwort gilt",
    done: "Zur Sicherheit wurdest du überall abgemeldet. Melde dich jetzt mit dem neuen Passwort an.",
    alreadyLoggedIn: (displayName: string) =>
      `Du bist als ${displayName} angemeldet. Melde dich erst ab, wenn du den Link benutzen möchtest.`,
  },
  {
    title: "New password",
    explanation: (username: string) =>
      `Choose a new password for your account ${username}.`,
    save: "Save password",
    doneTitle: "Your new password works",
    done: "To be safe, you were logged out everywhere. Now log in with the new password.",
    alreadyLoggedIn: (displayName: string) =>
      `You are logged in as ${displayName}. Log out first if you want to use the link.`,
  },
);
