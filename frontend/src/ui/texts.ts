import { defineTexts } from "../i18n/language";

export const commonTexts = defineTexts(
  {
    loading: "Wird geladen…",
    tryAgain: "Noch einmal versuchen",
    cancel: "Abbrechen",
    save: "Speichern",
    saved: "Gespeichert",
  },
  {
    loading: "Loading…",
    tryAgain: "Try again",
    cancel: "Cancel",
    save: "Save",
    saved: "Saved",
  },
);

/** By the stable code of the hub, see ARCHITECTURE.md 10. */
export const errorTexts = defineTexts<Record<string, string>>(
  {
    UNKNOWN: "Das hat nicht geklappt. Bitte versuche es noch einmal.",
    UNREACHABLE: "Der GameHub ist gerade nicht erreichbar.",
    ACCESS_DENIED: "Dafür fehlen dir die Rechte.",
    DISPLAY_NAME_INVALID:
      "Ein Anzeigename hat 2 bis 20 Zeichen und enthält mindestens einen Buchstaben oder eine Ziffer.",
    GAME_NOT_FOUND: "Dieses Spiel gibt es nicht.",
    NOT_YOUR_GAME: "Nur der Entwickler dieses Spiels kann es ändern.",
    SLUG_INVALID:
      "Eine Kennung hat 3 bis 40 Kleinbuchstaben, Ziffern und einzelne Bindestriche und beginnt mit einem Buchstaben.",
    SLUG_TAKEN: "Diese Kennung gehört schon einem anderen Spiel.",
    DESCRIPTION_INVALID:
      "Eine Beschreibung hat höchstens 500 Zeichen und enthält keine Tabulatoren oder unsichtbaren Zeichen.",
    IMAGE_INVALID:
      "Ein Vorschaubild ist eine PNG-, JPEG- oder WebP-Datei mit höchstens 1 MB.",
    MANIFEST_INVALID: "Das Manifest ist nicht in Ordnung:",
    IMAGE_REGISTRY_UNAVAILABLE:
      "Die Image-Registry antwortet gerade nicht. Bitte versuche es später noch einmal.",
    VERSION_NOT_FOUND: "Diese Version gibt es nicht.",
    VERSION_STATUS_CONFLICT:
      "Der Stand dieser Version hat sich inzwischen geändert.",
    REASON_INVALID:
      "Bitte gib einen Grund mit höchstens 500 Zeichen an, ohne Tabulatoren und unsichtbare Zeichen.",
  },
  {
    UNKNOWN: "That did not work. Please try again.",
    UNREACHABLE: "The GameHub cannot be reached at the moment.",
    ACCESS_DENIED: "You are not allowed to do that.",
    DISPLAY_NAME_INVALID:
      "A display name has 2 to 20 characters and contains at least one letter or digit.",
    GAME_NOT_FOUND: "This game does not exist.",
    NOT_YOUR_GAME: "Only the developer of this game can change it.",
    SLUG_INVALID:
      "A slug has 3 to 40 lowercase letters, digits and single hyphens and starts with a letter.",
    SLUG_TAKEN: "Another game already has this slug.",
    DESCRIPTION_INVALID:
      "A description has at most 500 characters and no tabs or invisible characters.",
    IMAGE_INVALID:
      "A preview image is a PNG, JPEG or WebP file with at most 1 MB.",
    MANIFEST_INVALID: "The manifest is not valid:",
    IMAGE_REGISTRY_UNAVAILABLE:
      "The image registry does not answer at the moment. Please try again later.",
    VERSION_NOT_FOUND: "This version does not exist.",
    VERSION_STATUS_CONFLICT:
      "The status of this version has changed in the meantime.",
    REASON_INVALID:
      "Please enter a reason with at most 500 characters and no tabs or invisible characters.",
  },
);
