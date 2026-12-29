import { defineTexts } from "../../i18n/language";

export const catalogTexts = defineTexts(
  {
    greeting: (hour: number): string =>
      hour < 5 || hour >= 18
        ? "Guten Abend"
        : hour < 11
          ? "Guten Morgen"
          : "Hallo",
    yourLobby: "Deine Lobby",
    waiting: (names: string[]) =>
      names.length === 0
        ? "Hol dir Mitspieler dazu"
        : names.length === 1
          ? `${names[0]} wartet auf dich`
          : `${names.length} Mitspieler warten auf dich`,
    newLobby: "Neue Lobby",
    toLobby: "Zur Lobby",
    welcome: "Willkommen im GameHub",
    question: "Was spielen wir?",
    enter: "Jetzt mitspielen",
    turnLeft: "Roboter nach links drehen",
    turnRight: "Roboter nach rechts drehen",

    // A new lobby
    pickGame: "Spiel auswählen",
    whoMayJoin: "Wer darf beitreten?",
    openLobby: "Öffentlich",
    openLobbyHint: "Alle im GameHub können mitspielen.",
    privateLobby: "Privat",
    privateLobbyHint: "Nur mit Link oder Einladung.",
    friends: "Freunde einladen",
    friendsHint:
      "Sobald die Lobby offen ist, siehst du, wer gerade online ist, und kannst alle mit einem Klick einladen.",
    roomFor: (max: number) => `Platz für ${max} Spieler`,

    // All games
    refresh: "Aktualisieren",
    refreshing: "Wird geladen …",
    find: "Suchen",
    random: "Überrasch mich",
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
      min === max ? `${min} Spieler` : `${min}–${max} Spieler`,
    version: (version: string) => `Version ${version}`,
    allGames: "Alle Spiele",
    topThree: "Top 3 in diesem Monat",
    toLeaderboard: "Rangliste",
    noDescription: "Der Entwickler hat noch keine Beschreibung geschrieben.",
  },
  {
    greeting: (hour: number): string =>
      hour < 5 || hour >= 18
        ? "Good evening"
        : hour < 12
          ? "Good morning"
          : "Hello",
    yourLobby: "Your lobby",
    waiting: (names: string[]) =>
      names.length === 0
        ? "Get some players to join you"
        : names.length === 1
          ? `${names[0]} is waiting for you`
          : `${names.length} players are waiting for you`,
    newLobby: "New lobby",
    toLobby: "To the lobby",
    welcome: "Welcome to GameHub",
    question: "What shall we play?",
    enter: "Join the fun",
    turnLeft: "Turn the robot to the left",
    turnRight: "Turn the robot to the right",

    pickGame: "Choose a game",
    whoMayJoin: "Who may join?",
    openLobby: "Public",
    openLobbyHint: "Everybody in the GameHub can join.",
    privateLobby: "Private",
    privateLobbyHint: "Only with the link or an invitation.",
    friends: "Invite friends",
    friendsHint:
      "As soon as the lobby is open, you see who is online and can invite everybody with one click.",
    roomFor: (max: number) => `Room for ${max} players`,

    refresh: "Refresh",
    refreshing: "Refreshing…",
    find: "Search",
    random: "Surprise me",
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
        : `${min}–${max} players`,
    version: (version: string) => `Version ${version}`,
    allGames: "All games",
    topThree: "Top 3 this month",
    toLeaderboard: "Leaderboard",
    noDescription: "The developer has not written a description yet.",
  },
);
