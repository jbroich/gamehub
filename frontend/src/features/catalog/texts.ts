import { defineTexts } from "../../i18n/language";

export const catalogTexts = defineTexts(
  {
    title: "Spiele",
    hello: (name: string) => `Hallo ${name}!`,
    welcome: "Willkommen im GameHub",
    question: "Bereit für die",
    highlight: "nächste Runde?",
    introduction:
      "Spiel auswählen, Lobby erstellen und den Link mit Freunden teilen.",
    enter: "Jetzt mitspielen",
    refresh: "Aktualisieren",
    refreshing: "Wird geladen …",
    finishes: {
      violet: "Violett",
      coral: "Koralle",
      aqua: "Türkis",
      gold: "Gold",
    },
    finish: "Farbe des Roboters",
    random: "Zufälliges Spiel",
    again: "Nochmal würfeln",
    previous: "Vorheriges Spiel",
    next: "Nächstes Spiel",
    close: "Auswahl schließen",
    open: "Zum Spiel",
    spin: "Figur drehen",
    pause: "Animation anhalten",
    resume: "Animation fortsetzen",
    controls:
      "Figur ziehen oder mit den Pfeiltasten drehen. Mit Eingabe zurücksetzen.",
    search: "Spiele suchen",
    group: "Spieleranzahl",
    favorites: "Favoriten",
    favorite: (name: string) => `${name} als Favorit auf diesem Gerät`,
    noFavorites:
      "Mit dem Stern am Cover speicherst du deine Lieblingsspiele auf diesem Gerät.",
    noMatches: "Für diese Auswahl gibt es keine Spiele.",
    reset: "Alle Spiele anzeigen",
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
    hello: (name: string) => `Hi ${name}!`,
    welcome: "Welcome to GameHub",
    question: "Ready for the",
    highlight: "next round?",
    introduction:
      "Pick a game, create a lobby and share the link with friends.",
    enter: "Join the fun",
    refresh: "Refresh",
    refreshing: "Refreshing…",
    finishes: {
      violet: "Violet",
      coral: "Coral",
      aqua: "Turquoise",
      gold: "Gold",
    },
    finish: "Robot color",
    random: "Random game",
    again: "Roll again",
    previous: "Previous game",
    next: "Next game",
    close: "Close selection",
    open: "View game",
    spin: "Spin the toy",
    pause: "Pause animation",
    resume: "Resume animation",
    controls:
      "Drag the toy or use the arrow keys to turn it. Press Enter to reset.",
    search: "Search games",
    group: "Group size",
    favorites: "Favorites",
    favorite: (name: string) => `Favorite ${name} on this device`,
    noFavorites:
      "Use the star on a cover to save your favorite games on this device.",
    noMatches: "No games match this selection.",
    reset: "Show all games",
    empty: "There are no games here yet. Check back soon!",
    by: (developerName: string) => `by ${developerName}`,
    players: (min: number, max: number) =>
      min === max
        ? min === 1
          ? "1 player"
          : `${min} players`
        : `${min} to ${max} players`,
    version: "Version",
    playerCount: "Players",
    developer: "Developer",
    back: "All games",
    noDescription: "The developer has not written a description yet.",
  },
);
