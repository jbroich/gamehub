import type { AchievementId } from "../../api/hub";
import { defineTexts } from "../../i18n/language";
import type { IconName } from "../../ui/Icon";

type Descriptions = Record<AchievementId, { name: string; how: string }>;

export const achievementSymbols: Record<AchievementId, IconName> = {
  FIRST_SESSION: "pad",
  FIRST_WIN: "trophy",
  THREE_WINS_IN_A_ROW: "streak",
  FIVE_WINS_IN_A_ROW: "streak",
  BIG_WIN: "star",
  THREE_GAMES_PLAYED: "compass",
  THREE_GAMES_WON: "crown",
  FIVE_TIMES_SECOND: "award",
  TWENTY_FIVE_SESSIONS: "award",
  HUNDRED_SESSIONS: "star",
};

/** For all achievements that a game defines itself. */
export const gameAchievementSymbol: IconName = "target";

const german: Descriptions = {
  FIRST_SESSION: { name: "Dabei!", how: "Spiel eine Runde zu Ende" },
  FIRST_WIN: { name: "Erster Sieg", how: "Gewinne eine Runde" },
  THREE_WINS_IN_A_ROW: { name: "Lauf", how: "Gewinne dreimal in Folge" },
  FIVE_WINS_IN_A_ROW: {
    name: "Unaufhaltsam",
    how: "Gewinne fünfmal in Folge",
  },
  BIG_WIN: {
    name: "Große Runde",
    how: "Gewinne gegen mindestens fünf andere",
  },
  THREE_GAMES_PLAYED: {
    name: "Entdecker",
    how: "Spiel drei verschiedene Spiele",
  },
  THREE_GAMES_WON: {
    name: "Alleskönner",
    how: "Gewinne in drei verschiedenen Spielen",
  },
  FIVE_TIMES_SECOND: {
    name: "Ewiger Zweiter",
    how: "Werde fünfmal Zweiter",
  },
  TWENTY_FIVE_SESSIONS: { name: "Stammgast", how: "Spiel 25 Runden" },
  HUNDRED_SESSIONS: { name: "Legende", how: "Spiel 100 Runden" },
};

const english: Descriptions = {
  FIRST_SESSION: { name: "Count me in", how: "Finish a session" },
  FIRST_WIN: { name: "First win", how: "Win a session" },
  THREE_WINS_IN_A_ROW: { name: "On a roll", how: "Win three times in a row" },
  FIVE_WINS_IN_A_ROW: { name: "Unstoppable", how: "Win five times in a row" },
  BIG_WIN: { name: "Big round", how: "Win against at least five others" },
  THREE_GAMES_PLAYED: { name: "Explorer", how: "Play three different games" },
  THREE_GAMES_WON: {
    name: "All-rounder",
    how: "Win in three different games",
  },
  FIVE_TIMES_SECOND: {
    name: "Always second",
    how: "Come second five times",
  },
  TWENTY_FIVE_SESSIONS: { name: "Regular", how: "Play 25 sessions" },
  HUNDRED_SESSIONS: { name: "Legend", how: "Play 100 sessions" },
};

export const achievementTexts = defineTexts(
  {
    title: "Erfolge",
    descriptions: german,
    unit: "Volt",
    earned: (volts: string) => `${volts} Volt verdient`,
    filter: "Welche Erfolge",
    ALL: "Alle",
    ACHIEVED: "Erreicht",
    MISSING: "Offen",
    nothing: "Hier ist gerade nichts.",
    locked: "Noch offen",
    explanation:
      "Jede Runde bringt 10 Volt und jeder geschlagene Mitspieler 5 dazu, Erfolge noch viel mehr. Pro Tag zählen die ersten 20 Runden.",
    achieved: (count: number, total: number) =>
      `${count} von ${total} Erfolgen erreicht`,
    achievedOn: "Erreicht",
    progress: (progress: number, target: number) => `${progress} von ${target}`,
    ofGame: (game: string) => `Erfolge in ${game}`,
    gameExplanation: (volts: number) =>
      `Diese Erfolge kommen vom Spiel selbst. Jeder bringt ${volts} Volt.`,

    // After a session
    charged: (volts: string) => `+${volts} Volt für dich`,
    newAchievement: "Neuer Erfolg",
    toAchievements: "Alle Erfolge",
  },
  {
    title: "Achievements",
    descriptions: english,
    unit: "volts",
    earned: (volts: string) => `${volts} volts earned`,
    filter: "Which achievements",
    ALL: "All",
    ACHIEVED: "Achieved",
    MISSING: "Open",
    nothing: "There is nothing here at the moment.",
    locked: "Still open",
    explanation:
      "Every session brings 10 volts and every player you beat another 5, achievements a lot more. The first 20 sessions of a day count.",
    achieved: (count: number, total: number) => `${count} of ${total} achieved`,
    achievedOn: "Achieved",
    progress: (progress: number, target: number) => `${progress} of ${target}`,
    ofGame: (game: string) => `Achievements in ${game}`,
    gameExplanation: (volts: number) =>
      `These achievements come from the game itself. Each one brings ${volts} volts.`,

    charged: (volts: string) => `+${volts} volts for you`,
    newAchievement: "New achievement",
    toAchievements: "All achievements",
  },
);
