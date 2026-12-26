import { defineTexts } from "../../i18n/language";

export const catalogTexts = defineTexts(
  {
    title: "Spiele",
    empty: "Noch gibt es hier keine Spiele. Schau bald wieder vorbei!",
    by: (developerName: string) => `von ${developerName}`,
    players: (min: number, max: number) =>
      min === max ? `${min} Spieler` : `${min} bis ${max} Spieler`,
    version: "Version",
    playerCount: "Spieler",
    developer: "Entwickler",
    back: "Alle Spiele",
    noDescription: "Der Entwickler hat noch keine Beschreibung geschrieben.",
  },
  {
    title: "Games",
    empty: "There are no games here yet. Check back soon!",
    by: (developerName: string) => `by ${developerName}`,
    players: (min: number, max: number) =>
      min === max ? `${min} players` : `${min} to ${max} players`,
    version: "Version",
    playerCount: "Players",
    developer: "Developer",
    back: "All games",
    noDescription: "The developer has not written a description yet.",
  },
);
