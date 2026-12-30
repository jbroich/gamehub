import { defineTexts } from "../../i18n/language";

const joinNames = (names: string[], and: string) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}`;

export const lobbyTexts = defineTexts(
  {
    title: "Lobby",
    toGames: "Zu den Spielen",

    // Getting into a lobby
    create: "Lobby erstellen",
    openLobby: "Lobby öffnen",
    openLobbyFor: (game: string) => `Lobby öffnen: ${game}`,
    openInvitation: "Einladung öffnen",
    linkOrCode: "Einladungslink oder Code",
    share: "Link teilen",
    inviteCode: "Einladungscode",
    join: "Lobby beitreten",
    joining: "Du trittst der Lobby bei…",
    switchQuestion:
      "Du bist schon in einer anderen Lobby. Möchtest du sie verlassen?",
    switchFrom: (game: string, others: string[], isInGame: boolean) =>
      `Du bist noch in der Lobby für ${game}${others.length > 0 ? ` mit ${joinNames(others, "und")}` : ""}.${isInGame ? " Dort läuft gerade ein Spiel." : ""} Möchtest du sie verlassen?`,
    switchLobby: "Andere Lobby verlassen",
    stay: "In meiner Lobby bleiben",
    noLobby:
      "Du bist gerade in keiner Lobby. Mach bei anderen mit oder erstelle deine eigene.",

    // Lobbies that everybody finds
    publicLobbies: "Gerade offen",
    playerCount: (count: number, max: number) => `${count} von ${max} Spielern`,
    alreadyPlaying: "spielen gerade, du bist ab der nächsten Runde dabei",
    joinPublic: "Mitspielen",
    joinName: (host: string) => `Mitspielen bei ${host}`,
    full: "Voll",
    visibleToAll: "Offene Lobby",
    visibleToAllHint:
      "Alle mit einem Konto sehen eure Lobby auf der Startseite und können mitspielen. Ohne Haken kommt man nur mit dem Link oder einer Einladung hinein.",
    publicForMembers:
      "Offene Lobby: Alle mit einem Konto sehen sie auf der Startseite und können mitspielen.",
    privateForMembers:
      "Private Lobby: Hinein kommt man nur mit dem Link oder einer Einladung.",

    // What happened
    interrupted: "Die Verbindung ist weg. Wir versuchen es weiter…",
    news: {
      JOINED: (name: string) => `${name} ist jetzt in der Lobby.`,
      LEFT: (name: string) => `${name} ist nicht mehr in der Lobby.`,
      HOST: (name: string) => `${name} ist jetzt der Host.`,
      YOU_ARE_HOST: () => "Du bist jetzt der Host.",
      GAME: (name: string) =>
        `Das Spiel ist jetzt ${name}. Alle müssen sich noch einmal bereit melden.`,
    },
    endings: {
      LEFT: "Du hast die Lobby verlassen.",
      LEFT_ELSEWHERE:
        "Du hast die Lobby in einem anderen Fenster oder auf einem anderen Gerät verlassen.",
      REMOVED:
        "Der Host hat dich aus der Lobby entfernt. Du kannst ihr nicht mehr beitreten.",
      CLOSED:
        "Die Lobby wurde geschlossen, zum Beispiel weil lange nichts passiert ist.",
      UNKNOWN:
        "Du bist nicht mehr in dieser Lobby. Sie wurde geschlossen, oder du hast sie verlassen oder wurdest entfernt, während die Verbindung weg war.",
    },
    toCurrentLobby: "Zu meiner jetzigen Lobby",

    // Members
    members: (count: number, max: number) => `Mitglieder (${count} von ${max})`,
    memberCount: (count: number, max: number) => `${count} von ${max}`,
    isPublic: "Öffentlich",
    isPrivate: "Privat",
    hasArrived: "ist in der Lobby!",
    changeLook: "Look ändern",
    host: "Host",
    ready: "Bereit",
    notReady: "Nicht bereit",
    notConnected: "Nicht verbunden",
    inTheGame: "Im Spiel",
    you: "Du",
    status: {
      inGame: {
        headline: "Das Spiel läuft",
        details: "Wer jetzt dazukommt, wartet auf das nächste.",
      },
      notPlayable: {
        headline: "Spiel nicht verfügbar",
        details:
          "Dieses Spiel kann gerade nicht gespielt werden. Der Host muss ein anderes aussuchen.",
      },
      tooFew: (missing: number) => ({
        headline: "Noch zu wenige",
        details:
          missing === 1
            ? "Es fehlt noch mindestens 1 Spieler."
            : `Es fehlen noch mindestens ${missing} Spieler.`,
      }),
      tooMany: (max: number) => ({
        headline: "Ihr seid zu viele",
        details: `Dieses Spiel erlaubt höchstens ${max} Spieler.`,
      }),
      notEveryoneReady: {
        headline: "Gleich geht’s los",
        details: "Noch sind nicht alle bereit.",
      },
      everyoneReady: {
        headline: "Alle bereit!",
        details: "Der Host gibt das Startsignal.",
      },
      everyoneReadyForHost: {
        headline: "Alle bereit!",
        details: "Du bist Host. Gib das Startsignal!",
      },
    },
    getReady: "Ich bin bereit",
    getUnready: "Doch nicht bereit",
    remove: "Entfernen",
    removeName: (name: string) => `${name} entfernen`,
    removeWarning: (name: string) =>
      `${name} wird aus der Lobby entfernt und kann nie wieder in diese Lobby zurückkommen.`,
    removed: (name: string) => `Du hast ${name} entfernt.`,
    handOver: "Zum Host machen",
    handOverName: (name: string) => `${name} zum Host machen`,
    handOverWarning: (name: string) =>
      `${name} entscheidet dann über die Lobby. Du bleibst dabei, aber zurückgeben kann dir die Rolle nur ${name}.`,
    handedOver: (name: string) =>
      `Du hast die Host-Rolle an ${name} übergeben.`,
    leave: "Lobby verlassen",
    leaveConfirm: "Jetzt verlassen",
    leaveAsMember:
      "Solange es die Lobby gibt und Platz ist, kommst du mit dem Einladungscode wieder hinein.",
    leaveAsHost: (nextHost: string) =>
      `${nextHost} ist am längsten dabei und wird dann der Host.`,
    leaveAsLast:
      "Außer dir ist niemand hier. Die Lobby wird dann endgültig geschlossen.",
    leaveAsLastInGame:
      "Außer dir ist niemand hier. Die Lobby wird dann endgültig geschlossen, und das laufende Spiel endet ohne Ergebnis.",

    // Game
    game: "Spiel",
    changeGame: "Spiel wechseln",
    chooseGame: "Neues Spiel",
    changeGameHint: "Danach müssen sich alle noch einmal bereit melden.",
    changeGameLater:
      "Das Spiel kannst du wechseln, sobald das laufende vorbei ist.",
    noOtherGame: "Im Moment gibt es kein anderes Spiel.",
    gameChanged: "Das Spiel ist gewechselt.",

    // Invitation
    vacancy: "Platz frei",
    vacancyHint: "Einladen",
    invite: "Freunde einladen",
    inviteLink: "Einladungslink",
    copyCode: "Code kopieren",
    copyLink: "Link kopieren",
    codeCopied: "Der Code ist kopiert.",
    linkCopied: "Der Link ist kopiert.",
    notCopied:
      "Dein Browser hat das Kopieren nicht erlaubt. Markiere den Link und kopiere ihn selbst.",
  },
  {
    title: "Lobby",
    toGames: "To the games",

    create: "Create lobby",
    openLobby: "Open lobby",
    openLobbyFor: (game: string) => `Open lobby: ${game}`,
    openInvitation: "Open invitation",
    linkOrCode: "Invite link or code",
    share: "Share link",
    inviteCode: "Invite code",
    join: "Join lobby",
    joining: "Joining the lobby…",
    switchQuestion:
      "You are already in another lobby. Do you want to leave it?",
    switchFrom: (game: string, others: string[], isInGame: boolean) =>
      `You are still in the lobby for ${game}${others.length > 0 ? ` with ${joinNames(others, "and")}` : ""}.${isInGame ? " A game is running there." : ""} Do you want to leave it?`,
    switchLobby: "Leave the other lobby",
    stay: "Stay in my lobby",
    noLobby:
      "You are not in a lobby right now. Join others or create your own.",

    publicLobbies: "Open right now",
    playerCount: (count: number, max: number) => `${count} of ${max} players`,
    alreadyPlaying: "playing right now, you can join the next session",
    joinPublic: "Join",
    joinName: (host: string) => `Join ${host}`,
    full: "Full",
    visibleToAll: "Open lobby",
    visibleToAllHint:
      "Everybody with an account sees your lobby on the start page and can join. Without the check mark, only the link or an invitation leads into it.",
    publicForMembers:
      "Open lobby: everybody with an account sees it on the start page and can join.",
    privateForMembers:
      "Private lobby: only the link or an invitation leads into it.",

    interrupted: "The connection is lost. Trying again…",
    news: {
      JOINED: (name: string) => `${name} is in the lobby now.`,
      LEFT: (name: string) => `${name} is no longer in the lobby.`,
      HOST: (name: string) => `${name} is the host now.`,
      YOU_ARE_HOST: () => "You are the host now.",
      GAME: (name: string) =>
        `The game is ${name} now. Everyone has to get ready again.`,
    },
    endings: {
      LEFT: "You left the lobby.",
      LEFT_ELSEWHERE:
        "You left the lobby in another window or on another device.",
      REMOVED:
        "The host removed you from the lobby. You cannot join it anymore.",
      CLOSED:
        "The lobby was closed, for example because nothing happened for a long time.",
      UNKNOWN:
        "You are no longer in this lobby. It was closed, or you left or were removed while the connection was lost.",
    },
    toCurrentLobby: "To my current lobby",

    members: (count: number, max: number) => `Members (${count} of ${max})`,
    memberCount: (count: number, max: number) => `${count} of ${max}`,
    isPublic: "Public",
    isPrivate: "Private",
    hasArrived: "is in the lobby!",
    changeLook: "Change look",
    host: "Host",
    ready: "Ready",
    notReady: "Not ready",
    notConnected: "Not connected",
    inTheGame: "In the game",
    you: "You",
    status: {
      inGame: {
        headline: "The game is on",
        details: "Whoever joins now waits for the next one.",
      },
      notPlayable: {
        headline: "Game not available",
        details:
          "This game cannot be played at the moment. The host has to choose another one.",
      },
      tooFew: (missing: number) => ({
        headline: "Not enough players",
        details:
          missing === 1
            ? "At least 1 more player is needed."
            : `At least ${missing} more players are needed.`,
      }),
      tooMany: (max: number) => ({
        headline: "Too many players",
        details: `This game allows at most ${max} players.`,
      }),
      notEveryoneReady: {
        headline: "Almost there",
        details: "Not everyone is ready yet.",
      },
      everyoneReady: {
        headline: "Everyone is ready!",
        details: "The host gives the signal to start.",
      },
      everyoneReadyForHost: {
        headline: "Everyone is ready!",
        details: "You are the host. Give the signal!",
      },
    },
    getReady: "I am ready",
    getUnready: "Not ready after all",
    remove: "Remove",
    removeName: (name: string) => `Remove ${name}`,
    removeWarning: (name: string) =>
      `${name} is removed from the lobby and can never come back into this lobby.`,
    removed: (name: string) => `You removed ${name}.`,
    handOver: "Make host",
    handOverName: (name: string) => `Make host: ${name}`,
    handOverWarning: (name: string) =>
      `${name} then decides about the lobby. You stay in it, but only ${name} can give the role back to you.`,
    handedOver: (name: string) => `You handed over the host role to ${name}.`,
    leave: "Leave lobby",
    leaveConfirm: "Leave now",
    leaveAsMember:
      "As long as the lobby exists and has room, the invite code gets you back in.",
    leaveAsHost: (nextHost: string) =>
      `${nextHost} has been here the longest and then becomes the host.`,
    leaveAsLast:
      "Nobody is here except you. The lobby is then closed for good.",
    leaveAsLastInGame:
      "Nobody is here except you. The lobby is then closed for good, and the running game ends without a result.",

    game: "Game",
    changeGame: "Change game",
    chooseGame: "New game",
    changeGameHint: "Everyone has to get ready again afterwards.",
    changeGameLater: "You can change the game once the running one is over.",
    noOtherGame: "There is no other game at the moment.",
    gameChanged: "The game is changed.",

    vacancy: "Open slot",
    vacancyHint: "Invite",
    invite: "Invite friends",
    inviteLink: "Invite link",
    copyCode: "Copy code",
    copyLink: "Copy link",
    codeCopied: "The code is copied.",
    linkCopied: "The link is copied.",
    notCopied:
      "Your browser did not allow copying. Select the link and copy it yourself.",
  },
);
