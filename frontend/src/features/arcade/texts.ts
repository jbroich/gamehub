import { defineTexts } from "../../i18n/language";

export const arcadeTexts = defineTexts(
  {
    title: "Spielhalle",
    toList: "Zur Spieleliste",
    toLobby: "Zu deiner Lobby",
    interrupted:
      "Die Verbindung ist unterbrochen. Die anderen sehen gerade nicht, wohin du läufst.",
    invisible: "Du bist unsichtbar. Die anderen sehen dich hier nicht.",
    toVisibility: "Ändern",
    noGraphics:
      "Dein Browser kann die Spielhalle nicht in 3D zeigen. Spiele und Leute findest du trotzdem hier.",
    view: "Spielhalle in 3D. Mit den Pfeiltasten läufst du, mit Q und E drehst du die Kamera. Alle Spiele und Leute stehen auch in den Listen daneben.",
    help: "Tippe auf den Boden oder einen Automaten, um hinzulaufen. Ziehen dreht die Kamera.",
    helpWithKeys: "WASD und die Pfeiltasten gehen auch.",
    people: "Leute",
    here: "In der Spielhalle",
    nobodyHere: "Außer dir ist gerade niemand hier.",
    elsewhere: "Online, aber nicht hier",
    nobodyElsewhere: "Sonst ist gerade niemand online.",
    games: "Spiele",
    noGames: "Noch gibt es hier keine Spiele.",
    details: "Mehr über das Spiel",
    waiting: (count: number) =>
      count === 1 ? "1 Lobby offen" : `${count} Lobbys offen`,
  },
  {
    title: "Arcade",
    toList: "To the list of games",
    toLobby: "To your lobby",
    interrupted:
      "The connection is interrupted. The others cannot see where you walk right now.",
    invisible: "You are invisible. The others cannot see you here.",
    toVisibility: "Change",
    noGraphics:
      "Your browser cannot show the arcade in 3D. You still find all games and people here.",
    view: "Arcade in 3D. Walk with the arrow keys and turn the camera with Q and E. All games and people are also in the lists next to it.",
    help: "Tap the floor or a machine to walk there. Drag to turn the camera.",
    helpWithKeys: "WASD and the arrow keys work as well.",
    people: "People",
    here: "In the arcade",
    nobodyHere: "Nobody else is here right now.",
    elsewhere: "Online, but not here",
    nobodyElsewhere: "Nobody else is online right now.",
    games: "Games",
    noGames: "There are no games here yet.",
    details: "More about the game",
    waiting: (count: number) =>
      count === 1 ? "1 open lobby" : `${count} open lobbies`,
  },
);
