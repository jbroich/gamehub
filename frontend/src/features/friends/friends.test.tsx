import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Friend, FriendList } from "../../api/hub";
import {
  createEmptyAnswer,
  createProblem,
  failToConnect,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails, createMember } from "../../test/lobbies";
import { startLobbySocket, startPlayerSocket } from "../../test/lobbySocket";

const jonas: Friend = {
  userId: "id-of-jonas",
  displayName: "jonas",
  presence: "ONLINE",
};
const lea: Friend = {
  userId: "id-of-lea",
  displayName: "lea",
  presence: "IN_GAME",
};
const ben: Friend = {
  userId: "id-of-ben",
  displayName: "ben",
  presence: "OFFLINE",
};
const addJonas = "PUT /me/friends/id-of-jonas";
const removeJonas = "DELETE /me/friends/id-of-jonas";
const searchJonas = "GET /players?displayName=jonas";
const nobody = { friends: [], received: [], sent: [] };

afterEach(() => {
  vi.useRealTimers();
});

function openFriends(friends: Partial<FriendList> = {}) {
  const hub = startHub();
  hub.answers[addJonas] = createEmptyAnswer;
  hub.answers[removeJonas] = createEmptyAnswer;
  const playerSocket = startPlayerSocket();
  playerSocket.friends = { ...nobody, ...friends };
  openPage("/friends");
  return { hub, playerSocket };
}

const readFriend = async (name: string) =>
  (await screen.findByRole("button", { name: `Player card of ${name}` }))
    .closest("li")
    ?.querySelector(".presence")?.textContent;

test("friends show whether they are online, on the page and in the header", async () => {
  const { playerSocket } = openFriends({ friends: [jonas, lea, ben] });

  expect(await readFriend("jonas")).toBe("Online");
  expect(await readFriend("lea")).toBe("Playing");
  expect(await readFriend("ben")).toBe("Offline");
  expect(screen.getByText("2 of 3 online")).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Friends: 2 online" }),
  ).toBeInTheDocument();

  await playerSocket.sendFriends({
    friends: [lea, ben, { ...jonas, presence: "OFFLINE" }],
  });

  expect(await readFriend("jonas")).toBe("Offline");
  expect(
    screen.getByRole("link", { name: "Friends: 1 online" }),
  ).toBeInTheDocument();
});

test("without friends, the page says how to find some", async () => {
  openFriends();
  expect(await screen.findByText(/Your friends appear here/)).toBeVisible();
});

test("a request can be accepted or declined", async () => {
  const { hub, playerSocket } = openFriends();
  await screen.findByText(/Your friends appear here/);

  await playerSocket.sendFriends({ received: [jonas] });
  expect(
    screen.getByRole("link", { name: "Friends: 0 online, 1 new request" }),
  ).toBeInTheDocument();
  fireEvent.click(getButton("Accept the request of jonas"));
  await vi.waitFor(() => expect(hub.calls).toContain(addJonas));

  await vi.waitFor(() =>
    expect(getButton("Decline the request of jonas")).toBeEnabled(),
  );
  fireEvent.click(getButton("Decline the request of jonas"));
  await vi.waitFor(() => expect(hub.calls).toContain(removeJonas));

  await playerSocket.sendFriends({ received: [], friends: [jonas] });
  expect(await readFriend("jonas")).toBe("Online");
  expect(screen.queryByText("New requests")).not.toBeInTheDocument();
});

test("a request can be taken back", async () => {
  const { hub } = openFriends({ sent: [jonas] });

  fireEvent.click(await findButton("Take back the request to jonas"));

  await vi.waitFor(() => expect(hub.calls).toContain(removeJonas));
});

test("a friend is only removed after a confirmation", async () => {
  const { hub } = openFriends({ friends: [jonas] });

  fireEvent.click(await findButton("Remove jonas from your friends"));
  const dialog = await screen.findByRole("dialog");
  expect(hub.calls).not.toContain(removeJonas);
  fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

  await vi.waitFor(() => expect(hub.calls).toContain(removeJonas));
  await vi.waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

test("a refused change is explained", async () => {
  const { hub } = openFriends({ received: [jonas] });
  hub.answers[addJonas] = () => createProblem(404, "PLAYER_NOT_FOUND");

  fireEvent.click(await findButton("Accept the request of jonas"));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This account does not exist anymore.",
  );
});

test("players are found by their name and asked", async () => {
  const { hub, playerSocket } = openFriends();
  hub.answers[searchJonas] = () =>
    Response.json([{ userId: "id-of-jonas", displayName: "jonas" }]);

  fireEvent.change(await screen.findByLabelText("Name"), {
    target: { value: " jonas " },
  });
  fireEvent.click(getButton("Search"));
  fireEvent.click(await findButton("Add jonas as a friend"));
  await vi.waitFor(() => expect(hub.calls).toContain(addJonas));

  await playerSocket.sendFriends({ sent: [jonas] });
  expect(screen.getByText("Request sent")).toBeInTheDocument();
});

test("a name that nobody has, and a search that fails", async () => {
  const { hub } = openFriends();
  hub.answers[searchJonas] = () => Response.json([]);
  fireEvent.change(await screen.findByLabelText("Name"), {
    target: { value: "jonas" },
  });
  fireEvent.click(getButton("Search"));
  expect(await screen.findByText("Nobody is called “jonas”.")).toBeVisible();

  hub.answers[searchJonas] = failToConnect;
  fireEvent.click(getButton("Search"));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText(/Nobody is called/)).not.toBeInTheDocument();
});

test("a lost connection is mentioned, because the list may be outdated", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { playerSocket } = openFriends({ friends: [jonas] });
  await readFriend("jonas");

  playerSocket.isReachable = false;
  await playerSocket.close();
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(screen.getByRole("alert")).toHaveTextContent("interrupted");
  expect(
    screen.queryByRole("link", { name: /online/ }),
  ).not.toBeInTheDocument();

  playerSocket.isReachable = true;
  await act(() => vi.advanceTimersByTimeAsync(30_000));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(await readFriend("jonas")).toBe("Online");
});

test("the page explains if there is no connection at all", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  startHub();
  startPlayerSocket().isReachable = false;
  openPage("/friends");
  await screen.findByRole("heading", { name: "Find friends" });

  await act(() => vi.advanceTimersByTimeAsync(10_000));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
});

test("the card of a player tells about the friendship as well", async () => {
  const { hub, playerSocket } = openFriends({ friends: [jonas] });
  hub.answers["GET /players/id-of-jonas/showcase"] = () =>
    Response.json({ achievements: [] });

  fireEvent.click(await findButton("Player card of jonas"));
  const card = within(await screen.findByRole("dialog"));
  expect(card.getByText("You are friends")).toBeInTheDocument();
  fireEvent.click(card.getByRole("button", { name: "Close" }));

  await playerSocket.sendFriends({ friends: [], received: [jonas] });
  fireEvent.click(getButton("Player card of jonas"));
  const newCard = within(await screen.findByRole("dialog"));
  expect(
    newCard.getByText("jonas would like to be your friend."),
  ).toBeInTheDocument();
  fireEvent.click(newCard.getByRole("button", { name: /^Accept/ }));
  await vi.waitFor(() => expect(hub.calls).toContain(addJonas));
});

test("friends come first among those who can be called into a lobby", async () => {
  const lobby = createLobbyDetails({
    members: [createMember("mia", { host: true, you: true })],
  });
  const hub = startHub();
  hub.answers["GET /me/lobby"] = () => Response.json(lobby);
  hub.answers["GET /lobbies/lobby-1/callable-players"] = () =>
    Response.json([
      { userId: "id-of-ada", displayName: "ada", online: true },
      { userId: "id-of-jonas", displayName: "jonas", online: true },
    ]);
  startLobbySocket(lobby);
  startPlayerSocket().friends = { ...nobody, friends: [jonas] };
  openPage("/lobby");

  fireEvent.click(await findButton("Invite friends"));

  await findButton("Invite jonas");
  expect(
    screen
      .getAllByRole("button", { name: /^Invite (ada|jonas)$/ })
      .map((button) => button.closest("li")?.textContent),
  ).toEqual(["jonasFriendInvite", "adaInvite"]);
});
