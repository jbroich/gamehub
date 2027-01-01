import { defineTexts } from "../i18n/language";

export const commonTexts = defineTexts(
  {
    loading: "Wird geladen…",
    tryAgain: "Noch einmal versuchen",
    cancel: "Abbrechen",
    close: "Schließen",
    save: "Speichern",
    saved: "Gespeichert",
  },
  {
    loading: "Loading…",
    tryAgain: "Try again",
    cancel: "Cancel",
    close: "Close",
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
    INVITE_LINK_INVALID:
      "Füge einen Einladungslink von diesem GameHub oder den achtstelligen Code ein.",
    INVITE_CODE_INVALID:
      "Zu diesem Einladungscode gibt es keine Lobby. Vielleicht ist er falsch geschrieben, oder die Lobby wurde inzwischen geschlossen.",
    TOO_MANY_ATTEMPTS:
      "Das waren zu viele falsche Einladungscodes. Bitte warte eine Minute und versuche es dann noch einmal.",
    INVITATION_INVALID:
      "Diese Einladung gilt nicht mehr. Sie wurde schon benutzt, zurückgezogen oder ist abgelaufen. Frag nach einer neuen.",
    INVITATION_NOT_FOUND:
      "Diese Einladung gibt es nicht mehr. Vielleicht hat gerade jemand damit ein Konto angelegt.",
    PASSWORD_LINK_INVALID:
      "Dieser Link gilt nicht mehr. Er wurde schon benutzt, durch einen neuen ersetzt oder ist abgelaufen. Frag einen Admin nach einem neuen.",
    USERNAME_TAKEN: "Diesen Benutzernamen hat schon jemand.",
    USERNAME_INVALID:
      "Ein Benutzername hat 3 bis 20 Zeichen und keine Sonderzeichen.",
    PASSWORD_INVALID:
      "Ein Passwort hat mindestens 8 Zeichen und ist nicht der Benutzername.",
    PASSWORDS_DIFFERENT: "Die beiden Passwörter sind nicht gleich.",
    LOGIN_SERVICE_UNAVAILABLE:
      "Der Anmeldedienst antwortet gerade nicht. Es ist noch nichts passiert, bitte versuche es gleich noch einmal.",
    ACCOUNT_NOT_FOUND:
      "Dieses Konto gibt es nicht mehr. Vielleicht wurde es gerade gelöscht.",
    LOBBY_FULL: "Diese Lobby ist voll.",
    LOBBY_NOT_PUBLIC:
      "Diese Lobby ist nicht mehr offen. Sie wurde geschlossen oder ist jetzt privat.",
    REMOVED_FROM_LOBBY:
      "Der Host hat dich aus dieser Lobby entfernt. Du kannst ihr nicht mehr beitreten.",
    ALREADY_IN_LOBBY: "Du bist schon in einer anderen Lobby.",
    NOT_IN_LOBBY: "Du bist in keiner Lobby.",
    LOBBY_NOT_FOUND: "Du bist nicht mehr in dieser Lobby.",
    MEMBER_NOT_FOUND: "Dieser Spieler ist nicht mehr in der Lobby.",
    NOT_THE_HOST: "Das kann nur der Host der Lobby.",
    LOBBY_IN_GAME: "Das geht nicht, solange ein Spiel läuft.",
    TOO_MANY_PLAYERS: "Für dieses Spiel sind zu viele Spieler in der Lobby.",
    TOO_FEW_PLAYERS: "Für dieses Spiel sind zu wenige Spieler in der Lobby.",
    LOBBY_NOT_READY: "Es sind nicht mehr alle bereit.",
    GAME_NOT_PLAYABLE:
      "Dieses Spiel kann gerade nicht gespielt werden. Such ein anderes aus.",
    SESSION_NOT_FOUND: "Bei diesem Spiel bist du nicht dabei.",
    SESSION_NOT_RUNNING: "Dieses Spiel läuft gerade nicht.",
    SESSION_FULL: "In diesem Spiel ist kein Platz mehr frei.",
    LATE_JOIN_NOT_SUPPORTED:
      "In dieses Spiel kann man nicht später einsteigen.",
    FRIEND_IS_SELF: "Das bist du selbst.",
    PLAYER_NOT_FOUND: "Dieses Konto gibt es nicht mehr.",
    PLAYER_NOT_AVAILABLE: "Diese Person ist gerade nicht mehr erreichbar.",
    PUSH_DENIED:
      "Dein Browser erlaubt dem GameHub keine Benachrichtigungen. Du kannst das in den Einstellungen des Browsers für diese Seite ändern.",
    PUSH_FAILED:
      "Dieser Browser kann gerade keine Benachrichtigungen empfangen. Im privaten Modus geht es zum Beispiel nicht.",
    NOT_ENOUGH_VOLTS: "Dein Akku ist zu schwach dafür.",
    NOT_FOR_SALE: "Das bekommst du nur mit einem Erfolg.",
    ITEM_NOT_OWNED: "Das gehört dir noch nicht.",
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
    INVITE_LINK_INVALID:
      "Paste an invite link from this GameHub or the eight-character code.",
    INVITE_CODE_INVALID:
      "There is no lobby with this invite code. Maybe it is misspelled, or the lobby has been closed in the meantime.",
    TOO_MANY_ATTEMPTS:
      "Those were too many wrong invite codes. Please wait a minute and then try again.",
    INVITATION_INVALID:
      "This invitation is no longer valid. It was used or revoked, or it has expired. Ask for a new one.",
    INVITATION_NOT_FOUND:
      "This invitation no longer exists. Maybe somebody has just created an account with it.",
    PASSWORD_LINK_INVALID:
      "This link is no longer valid. It was used, replaced by a new one, or it has expired. Ask an admin for a new one.",
    USERNAME_TAKEN: "Somebody else already has this username.",
    USERNAME_INVALID:
      "A username has 3 to 20 characters and no special characters.",
    PASSWORD_INVALID:
      "A password has at least 8 characters and is not the username.",
    PASSWORDS_DIFFERENT: "The two passwords are not the same.",
    LOGIN_SERVICE_UNAVAILABLE:
      "The login service does not answer at the moment. Nothing has happened yet, please try again shortly.",
    ACCOUNT_NOT_FOUND:
      "This account no longer exists. Maybe it has just been deleted.",
    LOBBY_FULL: "This lobby is full.",
    LOBBY_NOT_PUBLIC:
      "This lobby is no longer open. It was closed or is private now.",
    REMOVED_FROM_LOBBY:
      "The host removed you from this lobby. You cannot join it anymore.",
    ALREADY_IN_LOBBY: "You are already in another lobby.",
    NOT_IN_LOBBY: "You are not in a lobby.",
    LOBBY_NOT_FOUND: "You are no longer in this lobby.",
    MEMBER_NOT_FOUND: "This player is no longer in the lobby.",
    NOT_THE_HOST: "Only the host of the lobby can do that.",
    LOBBY_IN_GAME: "This is not possible while a game is running.",
    TOO_MANY_PLAYERS: "There are too many players in the lobby for this game.",
    TOO_FEW_PLAYERS: "There are too few players in the lobby for this game.",
    LOBBY_NOT_READY: "Not everyone is ready anymore.",
    GAME_NOT_PLAYABLE:
      "This game cannot be played at the moment. Choose another one.",
    SESSION_NOT_FOUND: "You do not take part in this game.",
    SESSION_NOT_RUNNING: "This game is not running at the moment.",
    SESSION_FULL: "There is no free place in this game.",
    LATE_JOIN_NOT_SUPPORTED: "Nobody can join this game later.",
    FRIEND_IS_SELF: "That is you.",
    PLAYER_NOT_FOUND: "This account does not exist anymore.",
    PLAYER_NOT_AVAILABLE: "This person is not available anymore.",
    PUSH_DENIED:
      "Your browser does not allow notifications of the GameHub. You can change that in the settings of the browser for this page.",
    PUSH_FAILED:
      "This browser cannot receive notifications at the moment. It does not work in private mode, for example.",
    NOT_ENOUGH_VOLTS: "Your battery is too low for this.",
    NOT_FOR_SALE: "This only comes with an achievement.",
    ITEM_NOT_OWNED: "This is not yours yet.",
  },
);
