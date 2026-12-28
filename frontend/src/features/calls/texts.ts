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
    invite: "Einladen",
    inviteName: (name: string) => `${name} einladen`,
    WAITING: "Eingeladen",
    DECLINED: "Hat gerade keine Zeit",

    // In the profile
    visibilityTitle: "Online-Status",
    visible: "Zeigen, dass ich online bin",
    visibleHint:
      "Wer in einer Lobby ist, sieht dich dann und kann dich einladen. Ohne Haken bist du unsichtbar.",
  },
  {
    calls: "Invitations",
    invitesYou: (game: string) => `invites you to ${game}.`,
    accept: "Join",
    decline: "Decline",
    join: "Join lobby",

    online: "Online right now",
    nobodyOnline: "Nobody else is online right now.",
    invite: "Invite",
    inviteName: (name: string) => `Invite ${name}`,
    WAITING: "Invited",
    DECLINED: "Has no time right now",

    visibilityTitle: "Online status",
    visible: "Show that I am online",
    visibleHint:
      "Whoever is in a lobby sees you then and can invite you. Without the check mark, you are invisible.",
  },
);
