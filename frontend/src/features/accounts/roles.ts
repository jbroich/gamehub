import type { Role } from "../../api/hub";
import { defineTexts } from "../../i18n/language";

/** Each one includes the ones before it. */
export const roles: Role[] = ["PLAYER", "DEVELOPER", "ADMIN"];

export const roleTexts = defineTexts(
  {
    role: "Rolle",
    names: { PLAYER: "Spieler", DEVELOPER: "Entwickler", ADMIN: "Admin" },
    descriptions: {
      PLAYER: "Kann mitspielen.",
      DEVELOPER: "Kann mitspielen und eigene Spiele einreichen.",
      ADMIN:
        "Kann alles: Spiele freigeben, Runden abbrechen, Leute einladen und Rollen vergeben, auch Admin.",
    },
  },
  {
    role: "Role",
    names: { PLAYER: "Player", DEVELOPER: "Developer", ADMIN: "Admin" },
    descriptions: {
      PLAYER: "Can play.",
      DEVELOPER: "Can play and submit own games.",
      ADMIN:
        "Can do everything: approve games, cancel sessions, invite people and give roles, also admin.",
    },
  },
);
