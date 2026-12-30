import { defineTexts } from "../../i18n/language";

export const adminTexts = defineTexts(
  {
    title: "Freigaben",

    submittedTitle: "Wartet auf Freigabe",
    nothingSubmitted:
      "Gerade gibt es nichts zu tun. Reicht jemand eine neue Version ein, steht sie hier.",
    slug: "Kennung",
    developer: "Entwickler",
    noDeveloper: "Keiner mehr, das Konto wurde gelöscht",
    submittedAt: "Eingereicht",
    players: "Spieler",
    cpu: "CPU",
    cores: (count: string) => `${count} Kerne`,
    memory: "Arbeitsspeicher",
    maxDuration: "Höchstdauer",
    minutes: (count: number) => `${count} Minuten`,
    lateJoin: "Späteres Einsteigen",
    yesOrNo: (isTrue: boolean): string => (isTrue ? "Ja" : "Nein"),
    port: "Port",
    healthEndpoint: "Health-Endpunkt",
    image: "Image",
    privateImage: "Privates Image",
    privateImageHint:
      "Nur der GameHub darf es laden. Gehört das Package wirklich diesem Entwickler?",
    digest: "Digest",
    achievement: (number: number) => `Erfolg ${number}`,
    approve: "Freigeben",
    reject: "Ablehnen",
    reason: "Grund für die Ablehnung",
    reasonHint: "Der Entwickler liest diesen Text bei seiner Version.",

    sessionsTitle: "Laufende Runden",
    noSessions: "Gerade spielt niemand.",
    game: "Spiel",
    playersInSession: "Mitspieler",
    sessionStatus: {
      STARTING: "Startet",
      RUNNING: "Läuft",
    } as Record<string, string>,
    startedAt: "Gestartet",
    endsAt: "Endet spätestens",
    cancelSession: "Runde abbrechen",
    cancelSessionConfirm: "Für alle beenden",
    cancelSessionWarning:
      "Die Runde endet für alle ohne Ergebnis. Das lässt sich nicht rückgängig machen.",
    sessionCancelled: (gameName: string) =>
      `Die Runde ${gameName} ist abgebrochen.`,

    gamesTitle: "Alle Spiele",
    noGames: "Noch hat niemand ein Spiel angelegt.",
    status: "Status",
    gameStatus: { ACTIVE: "Nicht gesperrt", DISABLED: "Gesperrt" },
    activeVersion: "Aktive Version",
    noActiveVersion: "Keine",
    actions: "Aktionen",
    disable: "Sperren",
    disableWarning: (slug: string) =>
      `${slug} verschwindet aus dem Katalog, und niemand kann neue Partien starten. Laufende Partien enden ganz normal. Du kannst das Spiel jederzeit wieder entsperren.`,
    enable: "Entsperren",
    withdraw: "Version zurückziehen",
    automaticUpdates: "Automatische Updates",
    updatesOn: "Updates automatisch übernehmen",
    updatesOff: "Updates wieder einzeln freigeben",
    updatesWarning: (slug: string) =>
      `Jede neue Runde von ${slug} nimmt dann das neueste Image, und niemand schaut es vorher an. Neue Versionen gelten sofort, außer sie wechseln zu einem anderen privaten Image. Schalte das nur ein, wenn du dem Entwickler vertraust. Laufende Runden bleiben, wie sie sind.`,

    /** What has been done with a game or one of its versions. */
    done: {
      approved: (subject: string) => `${subject} ist freigegeben.`,
      rejected: (subject: string) => `${subject} ist abgelehnt.`,
      withdrawn: (subject: string) => `${subject} ist zurückgezogen.`,
      disabled: (subject: string) => `${subject} ist gesperrt.`,
      enabled: (subject: string) => `${subject} ist entsperrt.`,
      updatesOn: (subject: string) =>
        `${subject} übernimmt Updates jetzt automatisch.`,
      updatesOff: (subject: string) =>
        `Updates von ${subject} brauchen wieder eine Freigabe.`,
    },
  },
  {
    title: "Approvals",

    submittedTitle: "Waiting for approval",
    nothingSubmitted:
      "There is nothing to do right now. If someone submits a new version, it appears here.",
    slug: "Slug",
    developer: "Developer",
    noDeveloper: "None anymore, the account was deleted",
    submittedAt: "Submitted",
    players: "Players",
    cpu: "CPU",
    cores: (count: string) => `${count} cores`,
    memory: "Memory",
    maxDuration: "Maximum duration",
    minutes: (count: number) => `${count} minutes`,
    lateJoin: "Players can join later",
    yesOrNo: (isTrue: boolean): string => (isTrue ? "Yes" : "No"),
    port: "Port",
    healthEndpoint: "Health endpoint",
    image: "Image",
    privateImage: "Private image",
    privateImageHint:
      "Only the GameHub may load it. Does the package really belong to this developer?",
    digest: "Digest",
    achievement: (number: number) => `Achievement ${number}`,
    approve: "Approve",
    reject: "Reject",
    reason: "Reason for the rejection",
    reasonHint: "The developer reads this text next to the version.",

    sessionsTitle: "Running sessions",
    noSessions: "Nobody is playing right now.",
    game: "Game",
    playersInSession: "Players",
    sessionStatus: {
      STARTING: "Starting",
      RUNNING: "Running",
    } as Record<string, string>,
    startedAt: "Started",
    endsAt: "Ends at the latest",
    cancelSession: "Cancel session",
    cancelSessionConfirm: "End it for everyone",
    cancelSessionWarning:
      "The session ends for everyone without a result. This cannot be undone.",
    sessionCancelled: (gameName: string) =>
      `The session of ${gameName} is cancelled.`,

    gamesTitle: "All games",
    noGames: "Nobody has created a game yet.",
    status: "Status",
    gameStatus: { ACTIVE: "Not disabled", DISABLED: "Disabled" },
    activeVersion: "Active version",
    noActiveVersion: "None",
    actions: "Actions",
    disable: "Disable",
    disableWarning: (slug: string) =>
      `${slug} leaves the catalog and nobody can start new sessions. Running sessions end normally. You can enable the game again at any time.`,
    enable: "Enable",
    withdraw: "Withdraw version",
    automaticUpdates: "Automatic updates",
    updatesOn: "Use updates automatically",
    updatesOff: "Approve each update again",
    updatesWarning: (slug: string) =>
      `Every new session of ${slug} then uses the latest image, and nobody looks at it before. New versions apply right away, unless they switch to another private image. Only turn this on if you trust the developer. Running sessions stay as they are.`,

    done: {
      approved: (subject: string) => `${subject} is approved.`,
      rejected: (subject: string) => `${subject} is rejected.`,
      withdrawn: (subject: string) => `${subject} is withdrawn.`,
      disabled: (subject: string) => `${subject} is disabled.`,
      enabled: (subject: string) => `${subject} is enabled.`,
      updatesOn: (subject: string) =>
        `${subject} now uses updates automatically.`,
      updatesOff: (subject: string) =>
        `Updates of ${subject} need an approval again.`,
    },
  },
);

/** The key of its text, and which game or version it was. */
export interface Done {
  what: keyof (typeof adminTexts)["EN"]["done"];
  subject: string;
}
