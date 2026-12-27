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
    save: "Save",
    cancel: "Cancel",
    done: (username: string, role: string) =>
      `${username} is now: ${role}. This applies within a minute.`,
  },
);
