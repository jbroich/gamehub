import { defineTexts } from "../../i18n/language";

/** For admins, who invite others. */
export const invitationsTexts = defineTexts(
  {
    title: "Einladungen",
    explanation:
      "Ein Konto gibt es nur auf Einladung. Der Link führt zu einer Seite, auf der man sich Namen und Passwort aussucht.",
    audience: "Für wen?",
    onePerson: "Eine Person",
    aboutOnePerson: "Der Link gilt einmal und sieben Tage lang.",
    group: "Eine Gruppe",
    aboutGroup:
      "Bis zu 20 Leute können denselben Link benutzen, aber nur 15 Minuten lang.",
    uses: "Für wen",
    usesOfGroup: (useCount: number, maxUses: number) =>
      `Gruppe, ${useCount} von ${maxUses} dabei`,
    role: "Rolle",
    roles: { PLAYER: "Spieler", DEVELOPER: "Entwickler", ADMIN: "Admin" },
    aboutRoles: {
      PLAYER: "Kann mitspielen.",
      DEVELOPER: "Kann mitspielen und eigene Spiele einreichen.",
      ADMIN:
        "Kann alles: Spiele freigeben, Runden abbrechen und weitere Leute einladen, auch als Admin.",
    },
    adminWarning:
      "Wer diesen Link öffnet, bekommt alle Rechte. Schick ihn nur direkt an die Person, nicht in eine Gruppe.",
    create: "Einladung erstellen",
    newLink: "Link für die neue Einladung",
    newLinkHint:
      "Schick den Link jetzt weiter, er wird nur dieses eine Mal angezeigt.",
    copy: "Kopieren",
    share: "Teilen",
    copied: "Der Link ist kopiert.",
    notCopied: "Bitte kopiere den Link von Hand.",
    openTitle: "Offene Einladungen",
    nothingOpen: "Gerade ist keine Einladung offen.",
    createdAt: "Erstellt",
    expiresAt: "Gilt bis",
    actions: "Aktionen",
    revoke: "Zurückziehen",
    done: {
      created: "Die Einladung ist fertig.",
      revoked:
        "Die Einladung ist zurückgezogen, der Link führt nirgends mehr hin.",
    },
  },
  {
    title: "Invitations",
    explanation:
      "Accounts are by invitation only. The link leads to a page where people choose their name and password.",
    audience: "For whom?",
    onePerson: "One person",
    aboutOnePerson: "The link works once and lasts seven days.",
    group: "A group",
    aboutGroup:
      "Up to 20 people can use the same link, but only for 15 minutes.",
    uses: "For whom",
    usesOfGroup: (useCount: number, maxUses: number) =>
      `Group, ${useCount} of ${maxUses} joined`,
    role: "Role",
    roles: { PLAYER: "Player", DEVELOPER: "Developer", ADMIN: "Admin" },
    aboutRoles: {
      PLAYER: "Can play.",
      DEVELOPER: "Can play and submit own games.",
      ADMIN:
        "Can do everything: approve games, cancel sessions and invite others, also as admins.",
    },
    adminWarning:
      "Whoever opens this link gets all rights. Only send it to the person directly, not to a group.",
    create: "Create invitation",
    newLink: "Link for the new invitation",
    newLinkHint: "Pass the link on now, it is only shown this once.",
    copy: "Copy",
    share: "Share",
    copied: "The link has been copied.",
    notCopied: "Please copy the link by hand.",
    openTitle: "Open invitations",
    nothingOpen: "There are no open invitations.",
    createdAt: "Created",
    expiresAt: "Valid until",
    actions: "Actions",
    revoke: "Revoke",
    done: {
      created: "The invitation is ready.",
      revoked: "The invitation is revoked, the link no longer leads anywhere.",
    },
  },
);

/** For the person who was invited. */
export const invitationTexts = defineTexts(
  {
    title: "Willkommen beim GameHub",
    explanation:
      "Du wurdest eingeladen. Such dir einen Namen und ein Passwort aus, dann kannst du mitspielen.",
    username: "Benutzername",
    usernameHint:
      "3 bis 20 Zeichen. Damit meldest du dich an, er lässt sich später nicht ändern. Andere sehen ihn, bis du dir einen Anzeigenamen aussuchst.",
    password: "Passwort",
    passwordHint:
      "Mindestens 8 Zeichen. Merk es dir gut: Wir fragen nicht nach einer E-Mail-Adresse, deshalb kann nur ein Admin es zurücksetzen.",
    repeatedPassword: "Passwort wiederholen",
    create: "Konto anlegen",
    doneTitle: "Dein Konto ist fertig",
    done: (username: string) =>
      `Melde dich jetzt mit dem Benutzernamen ${username} an.`,
    alreadyLoggedIn: (displayName: string) =>
      `Du bist schon als ${displayName} angemeldet. Die Einladung ist für jemanden, der noch kein Konto hat.`,
  },
  {
    title: "Welcome to the GameHub",
    explanation:
      "You have been invited. Choose a name and a password, and you are ready to play.",
    username: "Username",
    usernameHint:
      "3 to 20 characters. You log in with it, and it cannot be changed later. Others see it until you choose a display name.",
    password: "Password",
    passwordHint:
      "At least 8 characters. Remember it well: we do not ask for an email address, so only an admin can reset it.",
    repeatedPassword: "Repeat password",
    create: "Create account",
    doneTitle: "Your account is ready",
    done: (username: string) => `Now log in with the username ${username}.`,
    alreadyLoggedIn: (displayName: string) =>
      `You are already logged in as ${displayName}. The invitation is for somebody without an account.`,
  },
);
