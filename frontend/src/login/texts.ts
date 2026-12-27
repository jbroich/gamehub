import { defineTexts } from "../i18n/language";

export const loginTexts = defineTexts(
  {
    logIn: "Anmelden",
    logOut: "Abmelden",
    loginNeeded:
      "Bitte melde dich an, um diese Seite zu sehen. Ein Konto gibt es nur auf Einladung.",
    roleMissing: "Für diese Seite fehlen dir die Rechte.",
    LOGIN_FAILED:
      "Die Anmeldung hat nicht geklappt. Bitte versuche es noch einmal.",
    LOGIN_CHANGED:
      "Deine Anmeldung hat sich inzwischen geändert. Es wurde nichts gespeichert oder gelöscht.",
    LOGOUT_INCOMPLETE:
      "Du bist im GameHub abgemeldet, aber der Anmeldedienst hat nicht geantwortet. Schließe alle Fenster dieses Browsers, falls ihn auch andere benutzen.",
  },
  {
    logIn: "Log in",
    logOut: "Log out",
    loginNeeded:
      "Please log in to see this page. Accounts are by invitation only.",
    roleMissing: "You are not allowed to see this page.",
    LOGIN_FAILED: "The login did not work. Please try again.",
    LOGIN_CHANGED:
      "Your login has changed in the meantime. Nothing was saved or deleted.",
    LOGOUT_INCOMPLETE:
      "You are logged out of the GameHub, but the login service did not answer. Close all windows of this browser if others use it as well.",
  },
);
