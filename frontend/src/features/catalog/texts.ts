import { defineTexts } from "../../i18n/language";

export const catalogTexts = defineTexts(
  {
    hello: (name: string, hour: number) =>
      (hour < 5 || hour >= 18
        ? "Guten Abend"
        : hour < 11
          ? "Guten Morgen"
          : "Hallo") +
      ", " +
      name +
      "!",
    yourLobby: "Deine Lobby",
    newLobby: "Neue Lobby",
    returnLobby: "Zur Lobby",
    isPrivate: "Nur mit Einladung",
    pickGame: "Spiel auswählen",
    openLobby: "Öffentlich",
    invites: "Du kannst nach dem Erstellen direkt Mitspieler einladen.",
    welcome: "Willkommen im GameHub",
    question: "Was spielen",
    highlight: "wir?",

    createFor: (name: string) => `Lobby für ${name} erstellen`,
    enter: "Jetzt mitspielen",
    refresh: "Aktualisieren",
    refreshing: "Wird geladen …",
    finishes: {
      violet: "Violett",
      coral: "Koralle",
      aqua: "Türkis",
      blue: "Blau",
    },
    finish: "Farbe des Roboters",
    random: "Überrasch mich",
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
      "Mit dem Herz am Cover speicherst du deine Lieblingsspiele auf diesem Gerät.",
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
    hello: (name: string, hour: number) =>
      (hour < 5 || hour >= 18
        ? "Good evening"
        : hour < 12
          ? "Good morning"
          : "Hello") +
      ", " +
      name +
      "!",
    yourLobby: "Your lobby",
    newLobby: "New lobby",
    returnLobby: "To the lobby",
    isPrivate: "Invite only",
    pickGame: "Choose a game",
    openLobby: "Public",
    invites: "Invite players as soon as the lobby opens.",
    welcome: "Welcome to GameHub",
    question: "What shall we",
    highlight: "play?",

    createFor: (name: string) => `Create lobby for ${name}`,
    enter: "Join the fun",
    refresh: "Refresh",
    refreshing: "Refreshing…",
    finishes: {
      violet: "Violet",
      coral: "Coral",
      aqua: "Turquoise",
      blue: "Blue",
    },
    finish: "Robot color",
    random: "Surprise me",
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
      "Use the heart on a cover to save your favorite games on this device.",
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
