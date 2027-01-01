import { defineTexts } from "../../i18n/language";

export const friendTexts = defineTexts(
  {
    title: "Freunde",
    summary: (online: number, requests: number) =>
      `Freunde: ${online} online` +
      (requests === 0
        ? ""
        : requests === 1
          ? ", 1 neue Anfrage"
          : `, ${requests} neue Anfragen`),
    mark: "Befreundet",
    interrupted:
      "Die Verbindung ist unterbrochen. Wer online ist, kann sich geändert haben.",

    received: "Neue Anfragen",
    accept: "Annehmen",
    acceptName: (name: string) => `Anfrage von ${name} annehmen`,
    decline: "Ablehnen",
    declineName: (name: string) => `Anfrage von ${name} ablehnen`,

    list: "Deine Freunde",
    count: (online: number, all: number) => `${online} von ${all} online`,
    ONLINE: "Online",
    IN_GAME: "Spielt gerade",
    OFFLINE: "Offline",
    nobody: "Hier stehen deine Freunde und wer von ihnen gerade online ist.",
    nobodyHint:
      "Suche unten nach einem Namen oder tippe in der Lobby oder der Spielhalle auf eine Person.",
    remove: "Entfernen",
    removeName: (name: string) => `${name} aus den Freunden entfernen`,
    removeQuestion: (name: string) =>
      `${name} aus deinen Freunden entfernen? Ihr seht dann beide nicht mehr in dieser Liste, ob der andere online ist.`,

    sent: "Warten auf Antwort",
    takeBack: "Zurückziehen",
    takeBackName: (name: string) => `Anfrage an ${name} zurückziehen`,

    search: "Freunde finden",
    searchHint:
      "Gib den ganzen Namen ein, so wie er im GameHub steht. Groß und klein ist egal.",
    name: "Name",
    find: "Suchen",
    notFound: (name: string) => `Niemand heißt „${name}“.`,
    sameName: "Mehrere heißen so. Das Bild hilft dir, die richtige zu finden.",
    add: "Als Freund hinzufügen",
    addName: (name: string) => `${name} als Freund hinzufügen`,
    isFriend: "Ihr seid Freunde",
    isAsked: "Anfrage gesendet",
    asksYou: (name: string) => `${name} möchte mit dir befreundet sein.`,
  },
  {
    title: "Friends",
    summary: (online: number, requests: number) =>
      `Friends: ${online} online` +
      (requests === 0
        ? ""
        : requests === 1
          ? ", 1 new request"
          : `, ${requests} new requests`),
    mark: "Friend",
    interrupted:
      "The connection is interrupted. Who is online may have changed.",

    received: "New requests",
    accept: "Accept",
    acceptName: (name: string) => `Accept the request of ${name}`,
    decline: "Decline",
    declineName: (name: string) => `Decline the request of ${name}`,

    list: "Your friends",
    count: (online: number, all: number) => `${online} of ${all} online`,
    ONLINE: "Online",
    IN_GAME: "Playing",
    OFFLINE: "Offline",
    nobody: "Your friends appear here, and who of them is online.",
    nobodyHint:
      "Search for a name below, or tap somebody in the lobby or the arcade.",
    remove: "Remove",
    removeName: (name: string) => `Remove ${name} from your friends`,
    removeQuestion: (name: string) =>
      `Remove ${name} from your friends? Neither of you will see in this list anymore whether the other one is online.`,

    sent: "Waiting for an answer",
    takeBack: "Take back",
    takeBackName: (name: string) => `Take back the request to ${name}`,

    search: "Find friends",
    searchHint:
      "Enter the whole name as it appears in the GameHub. Upper and lower case make no difference.",
    name: "Name",
    find: "Search",
    notFound: (name: string) => `Nobody is called “${name}”.`,
    sameName:
      "Several players have this name. The picture helps you to find the right one.",
    add: "Add as a friend",
    addName: (name: string) => `Add ${name} as a friend`,
    isFriend: "You are friends",
    isAsked: "Request sent",
    asksYou: (name: string) => `${name} would like to be your friend.`,
  },
);
