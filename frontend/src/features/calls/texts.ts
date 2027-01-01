import { defineTexts } from "../../i18n/language";

export const callTexts = defineTexts(
  {
    // On every page
    calls: "Einladungen",
    invitesYou: (game: string) => `lädt dich zu ${game} ein.`,
    accept: "Beitreten",
    decline: "Ablehnen",
    join: "Lobby beitreten",

    // In the lobby
    online: "Gerade online",
    nobodyOnline: "Gerade ist sonst niemand online.",
    reachable: "Per Nachricht erreichbar",
    reachableHint: "Sie bekommen eine Nachricht auf ihr Gerät.",
    invite: "Einladen",
    inviteAll: "Alle einladen",
    inviteName: (name: string) => `${name} einladen`,
    WAITING: "Eingeladen",
    DECLINED: "Hat gerade keine Zeit",

    // In the profile
    visibilityTitle: "Online-Status",
    visible: "Zeigen, dass ich online bin",
    visibleHint:
      "Wer in einer Lobby ist, sieht dich dann und kann dich einladen. Auch deine Freunde und alle in der Spielhalle sehen dich. Ohne Haken bist du unsichtbar und bekommst keine Einladungen.",
    pushTitle: "Benachrichtigungen",
    push: "Einladungen auf dieses Gerät schicken",
    pushHint:
      "Auch wenn der GameHub gerade nicht offen ist, aber nie mitten in einem Spiel. Gilt nur für diesen Browser.",
    NEEDS_HOME_SCREEN:
      "Auf iPhone und iPad geht das nur als App: Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Öffne den GameHub danach von dort und schalte es hier ein.",
    UNSUPPORTED: "Dieser Browser kann keine Benachrichtigungen empfangen.",
  },
  {
    calls: "Invitations",
    invitesYou: (game: string) => `invites you to ${game}.`,
    accept: "Join",
    decline: "Decline",
    join: "Join lobby",

    online: "Online right now",
    nobodyOnline: "Nobody else is online right now.",
    reachable: "Reachable by message",
    reachableHint: "They get a message on their device.",
    invite: "Invite",
    inviteAll: "Invite all",
    inviteName: (name: string) => `Invite ${name}`,
    WAITING: "Invited",
    DECLINED: "Has no time right now",

    visibilityTitle: "Online status",
    visible: "Show that I am online",
    visibleHint:
      "Whoever is in a lobby sees you then and can invite you. Your friends and everybody in the arcade see you as well. Without the check mark, you are invisible and get no invitations.",
    pushTitle: "Notifications",
    push: "Send invitations to this device",
    pushHint:
      "Even if the GameHub is not open, but never in the middle of a game. Only applies to this browser.",
    NEEDS_HOME_SCREEN:
      "On iPhone and iPad, this only works as an app: tap Share in Safari and then “Add to Home Screen”. Open the GameHub from there and turn it on here.",
    UNSUPPORTED: "This browser cannot receive notifications.",
  },
);
