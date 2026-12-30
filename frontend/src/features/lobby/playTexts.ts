import type { SessionDetails } from "../../api/hub";
import { defineTexts } from "../../i18n/language";

type EndReason = NonNullable<SessionDetails["endReason"]>;

/** Why there is no result, for every reason the hub knows. */
const endReasonsInGerman: Record<EndReason, string> = {
  CAPACITY_EXHAUSTED:
    "Gerade laufen zu viele Spiele gleichzeitig. Versucht es in ein paar Minuten noch einmal.",
  IMAGE_UNAVAILABLE:
    "Das Spiel konnte nicht geladen werden. Nehmt ein anderes, oder sagt dem Entwickler Bescheid.",
  START_TIMEOUT:
    "Das Spiel hat zu lange zum Starten gebraucht. Versucht es noch einmal.",
  INSTANCE_CRASHED: "Das Spiel ist abgestürzt.",
  HEARTBEAT_LOST: "Das Spiel hat nicht mehr reagiert und wurde beendet.",
  MAX_DURATION_REACHED:
    "Das Spiel hat länger gedauert als erlaubt und wurde beendet.",
  NOBODY_JOINED: "Niemand hat das Spiel geöffnet, deshalb wurde es beendet.",
  CANCELLED_BY_HOST: "Der Host hat das Spiel abgebrochen.",
  CANCELLED_BY_ADMIN: "Ein Admin hat das Spiel abgebrochen.",
  ABORTED_BY_GAME: "Das Spiel hat sich ohne Ergebnis beendet.",
};

const endReasonsInEnglish: Record<EndReason, string> = {
  CAPACITY_EXHAUSTED:
    "Too many games are running at the moment. Try again in a few minutes.",
  IMAGE_UNAVAILABLE:
    "The game could not be loaded. Choose another one, or tell the developer.",
  START_TIMEOUT: "The game took too long to start. Try again.",
  INSTANCE_CRASHED: "The game crashed.",
  HEARTBEAT_LOST: "The game did not respond anymore and was ended.",
  MAX_DURATION_REACHED: "The game took longer than allowed and was ended.",
  NOBODY_JOINED: "Nobody opened the game, so it was ended.",
  CANCELLED_BY_HOST: "The host cancelled the game.",
  CANCELLED_BY_ADMIN: "An admin cancelled the game.",
  ABORTED_BY_GAME: "The game ended without a result.",
};

export const playTexts = defineTexts(
  {
    start: "Spiel starten",
    started: "Das Spiel startet.",
    wins: (names: string[]) =>
      names.length === 1
        ? `${names[0]} gewinnt!`
        : names.length === 2
          ? `${names.join(" & ")} gewinnen!`
          : `${names.length} Sieger!`,
    placements: "Platzierungen",
    roundOver: "Runde vorbei!",
    replay: "Nochmal!",
    workshop: "Werkstatt",
    showLastGame: "Letztes Spiel ansehen",
    go: "Los!",
    starting:
      "Beim ersten Mal kann das ein paar Minuten dauern. Sobald es bereit ist, kommst du automatisch hinein.",
    running: "Das Spiel läuft.",
    runningWithoutYou: "Beim nächsten bist du wieder dabei.",
    joinable: "Du kannst noch einsteigen.",
    join: "Mitspielen",
    entering: "Du kommst jetzt ins Spiel…",
    enter: "Ins Spiel",
    enterAgain: "Zurück ins Spiel",
    cancel: "Spiel abbrechen",
    cancelWarning:
      "Das Spiel endet dann für alle ohne Ergebnis. Das lässt sich nicht rückgängig machen.",
    end: "Spiel beenden",
    endWarning:
      "Das Spiel endet dann für alle. Eure bisherigen Runden zählen, nur die laufende nicht.",
    ended: "Das Spiel ist vorbei.",
    endedByHost: "Der Host hat das Spiel beendet.",
    lastRound: (rounds: number) => `Letzte Runde (${rounds} gespielt)`,
    cancelConfirm: "Für alle beenden",
    cancelStay: "Weiterspielen lassen",
    endReasons: endReasonsInGerman,
    reasonOfTheGame: "Meldung des Spiels:",
    points: (score: string) => `${score} Punkte`,
    notFinished: "Nicht zu Ende gespielt",
    deletedPlayer: "Gelöschter Spieler",
    you: "du",
  },
  {
    start: "Start game",
    started: "The game is starting.",
    wins: (names: string[]) =>
      names.length === 1
        ? `${names[0]} wins!`
        : names.length === 2
          ? `${names.join(" & ")} win!`
          : `${names.length} winners!`,
    placements: "Placements",
    roundOver: "The round is over!",
    replay: "Play again!",
    workshop: "Workshop",
    showLastGame: "Show last game",
    go: "Go!",
    starting:
      "The first time, this can take a few minutes. As soon as it is ready, you get into it automatically.",
    running: "The game is running.",
    runningWithoutYou: "You can take part in the next one.",
    joinable: "You can still join.",
    join: "Join the game",
    entering: "You are getting into the game now…",
    enter: "Enter the game",
    enterAgain: "Back to the game",
    cancel: "Cancel game",
    cancelWarning:
      "The game then ends for everyone without a result. This cannot be undone.",
    end: "End game",
    endWarning:
      "The game then ends for everyone. Your rounds so far count, only the current one does not.",
    ended: "The game is over.",
    endedByHost: "The host ended the game.",
    lastRound: (rounds: number) => `Last round (${rounds} played)`,
    cancelConfirm: "End it for everyone",
    cancelStay: "Keep it running",
    endReasons: endReasonsInEnglish,
    reasonOfTheGame: "Message from the game:",
    points: (score: string) => `${score} points`,
    notFinished: "Did not finish",
    deletedPlayer: "Deleted player",
    you: "you",
  },
);
