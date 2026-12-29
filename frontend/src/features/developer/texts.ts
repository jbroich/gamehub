import { defineTexts } from "../../i18n/language";

export const developerTexts = defineTexts(
  {
    title: "Meine Spiele",
    empty: "Du hast noch kein Spiel angelegt.",
    emptyNextSteps:
      "Lege zuerst ein Spiel mit einer Kennung an. Danach reichst du eine Version ein, und sobald ein Admin sie freigibt, steht dein Spiel im Katalog.",

    createTitle: "Neues Spiel anlegen",
    slug: "Kennung",
    slugHint:
      "Sie steht in der Adresse deines Spiels und als id in deinem Manifest, zum Beispiel mein-spiel. Du kannst sie später nie mehr ändern.",
    nameBecomesPublic: (displayName: string) =>
      `Dein Anzeigename „${displayName}“ steht öffentlich im Katalog, sobald dein Spiel dort erscheint.`,
    create: "Spiel anlegen",

    disabled: "Von einem Admin gesperrt",
    notPublished: "Nichts veröffentlicht",
    activeVersion: (version: string) => `Aktive Version ${version}`,
    latestRejected: (version: string) => `Version ${version} wurde abgelehnt`,
    latestSubmitted: (version: string) =>
      `Version ${version} wartet auf Freigabe`,
    disabledHint:
      "Ein Admin hat dieses Spiel gesperrt. Es steht nicht im Katalog, und niemand kann es starten.",

    automaticUpdates:
      "Automatische Updates sind an: Lädst du ein neues Image unter demselben Tag hoch, nimmt es die nächste Runde. Laufende Runden bleiben, wie sie sind. Nur wenn sich am Manifest etwas ändert, reichst du eine neue Version ein. Sie gilt sofort, außer du wechselst zu einem anderen privaten Image.",
    updateProblems: {
      IMAGE_MISSING:
        "Dein neuestes Image ist nicht zu finden. Gibt es den Tag noch, und darf der GameHub das Image laden? Bis dahin läuft das bisherige weiter.",
      PLATFORM_MISSING:
        "Dein neuestes Image läuft nicht überall. Baue es für linux/amd64 und linux/arm64. Bis dahin läuft das bisherige weiter.",
    },

    back: "Meine Spiele",
    description: "Beschreibung",
    descriptionHint: "Änderungen gelten sofort, ohne Freigabe.",

    image: "Vorschaubild",
    imageHint:
      "PNG, JPEG oder WebP mit höchstens 1 MB, am besten im Format 16:9. Gilt sofort, ohne Freigabe.",
    chooseImage: "Bild auswählen",

    submitTitle: "Neue Version einreichen",
    manifest: "Manifest (JSON)",
    manifestHint: (slug: string) =>
      `Der Inhalt deiner Datei manifest.json. Die id darin ist ${slug}, jede Einreichung braucht eine neue Versionsnummer, und der GameHub muss das Image laden dürfen.`,
    chooseManifest: "Datei auswählen",
    notJson: "Das ist kein gültiges JSON:",
    submit: "Einreichen",
    submitting: "Der GameHub prüft das Manifest und das Image…",
    submitted: "Eingereicht. Jetzt prüft ein Admin die Version.",
    submittedAndActive: "Eingereicht. Die nächste Runde nimmt diese Version.",

    versions: "Versionen",
    noVersions: "Du hast noch keine Version eingereicht.",
    version: "Version",
    status: "Status",
    submittedAt: "Eingereicht",
    containerImage: "Image",
    privateImage: "Privat",
    digest: "Digest",
    actions: "Aktionen",
    versionStatus: {
      SUBMITTED: "Wartet auf Freigabe",
      APPROVED: "Freigegeben",
      REJECTED: "Abgelehnt",
      RETIRED: "Zurückgezogen",
    },
    active: "Aktiv",
    reason: (reason: string) => `Grund: ${reason}`,
    withdraw: "Zurückziehen",
    withdrawn: (version: string) => `Version ${version} ist zurückgezogen.`,
  },
  {
    title: "My games",
    empty: "You have not created a game yet.",
    emptyNextSteps:
      "Create a game with a slug first. Then submit a version, and as soon as an admin approves it, your game appears in the catalog.",

    createTitle: "Create a new game",
    slug: "Slug",
    slugHint:
      "It is part of the address of your game and the id in your manifest, for example my-game. You can never change it later.",
    nameBecomesPublic: (displayName: string) =>
      `Your display name “${displayName}” is public in the catalog as soon as your game appears there.`,
    create: "Create game",

    disabled: "Disabled by an admin",
    notPublished: "Nothing published",
    activeVersion: (version: string) => `Active version ${version}`,
    latestRejected: (version: string) => `Version ${version} was rejected`,
    latestSubmitted: (version: string) =>
      `Version ${version} is waiting for approval`,
    disabledHint:
      "An admin has disabled this game. It is not in the catalog and nobody can start it.",

    automaticUpdates:
      "Automatic updates are on: if you push a new image under the same tag, the next session uses it. Running sessions stay as they are. Only if something in the manifest changes, submit a new version. It applies right away, unless you switch to another private image.",
    updateProblems: {
      IMAGE_MISSING:
        "Your latest image cannot be found. Does the tag still exist, and may the GameHub load the image? Until then, the previous one keeps running.",
      PLATFORM_MISSING:
        "Your latest image does not run everywhere. Build it for linux/amd64 and linux/arm64. Until then, the previous one keeps running.",
    },

    back: "My games",
    description: "Description",
    descriptionHint: "Changes apply right away, without an approval.",

    image: "Preview image",
    imageHint:
      "PNG, JPEG or WebP with at most 1 MB, ideally in 16:9. Applies right away, without an approval.",
    chooseImage: "Choose image",

    submitTitle: "Submit a new version",
    manifest: "Manifest (JSON)",
    manifestHint: (slug: string) =>
      `The content of your file manifest.json. Its id is ${slug}, every submission needs a new version number, and the GameHub has to be allowed to load the image.`,
    chooseManifest: "Choose file",
    notJson: "This is not valid JSON:",
    submit: "Submit",
    submitting: "The GameHub is checking the manifest and the image…",
    submitted: "Submitted. Now an admin checks the version.",
    submittedAndActive: "Submitted. The next session uses this version.",

    versions: "Versions",
    noVersions: "You have not submitted a version yet.",
    version: "Version",
    status: "Status",
    submittedAt: "Submitted",
    containerImage: "Image",
    privateImage: "Private",
    digest: "Digest",
    actions: "Actions",
    versionStatus: {
      SUBMITTED: "Waiting for approval",
      APPROVED: "Approved",
      REJECTED: "Rejected",
      RETIRED: "Withdrawn",
    },
    active: "Active",
    reason: (reason: string) => `Reason: ${reason}`,
    withdraw: "Withdraw",
    withdrawn: (version: string) => `Version ${version} is withdrawn.`,
  },
);
