import type { components } from "./schema";

type Schemas = components["schemas"];

export type Profile = Schemas["Profile"];
export type Role = Profile["roles"][number];
export type Language = NonNullable<Profile["language"]>;
export type Csrf = Schemas["Csrf"];
export type CatalogGame = Schemas["CatalogGame"];
export type GameDetails = Schemas["GameDetails"];
export type GameStatus = GameDetails["status"];
export type VersionDetails = Schemas["VersionDetails"];
export type ReviewedVersion = Schemas["ReviewedVersion"];
export type ActiveSession = Schemas["ActiveSession"];
export type AccountDetails = Schemas["AccountDetails"];
export type Leaderboard = Schemas["Leaderboard"];
export type LeaderboardPeriod = "MONTH" | "ALL";
export type Achievements = Schemas["Achievements"];
export type AchievementDetails = Achievements["achievements"][number];
export type AchievementId = AchievementDetails["achievement"];
export type PlayedGame = Achievements["games"][number];
export type SessionReward = Schemas["SessionReward"];
export type Look = Schemas["Look"];
export type Shop = Schemas["Shop"];
export type ShopItemDetails = Shop["items"][number];
export type ShopItem = ShopItemDetails["item"];
export type ShopItemKind = ShopItemDetails["kind"];
export type InvitationDetails = Schemas["InvitationDetails"];
export type LobbyDetails = Schemas["LobbyDetails"];
export type SessionDetails = NonNullable<LobbyDetails["session"]>;
export type PublicLobby = Schemas["PublicLobby"];
export type PlayerNews = Schemas["PlayerNews"];
export type GameCall = PlayerNews["calls"][number];
export type FriendList = PlayerNews["friends"];
export type Friend = FriendList["friends"][number];
export type FoundPlayer = Schemas["FoundPlayer"];
export type CallablePlayer = Schemas["CallablePlayer"];
export type ArcadeDetails = Schemas["ArcadeDetails"];
export type ArcadeWalk = Schemas["NewWalk"];
export type ArcadeGesture = Schemas["NewGesture"]["gesture"];
export type PushSettings = Schemas["PushSettings"];
export type LobbyGame = LobbyDetails["game"];
export type LobbyMember = LobbyDetails["members"][number];

/**
 * Where the browser goes to log in.
 *
 * @param returnTo the path to open afterwards. The hub decides which ones it
 * accepts and otherwise opens the start page.
 */
export function createLoginUrl(language: Language, returnTo?: string): string {
  const loginUrl = `/oauth2/authorization/keycloak?language=${language.toLowerCase()}`;
  return returnTo === undefined
    ? loginUrl
    : `${loginUrl}&returnTo=${encodeURIComponent(returnTo)}`;
}

/** Keycloak asks for a confirmation there and then deletes the login. */
export function createDeleteLoginUrl(language: Language): string {
  return `${createLoginUrl(language)}&action=delete-account`;
}

export function createImageUrl(slug: string): string {
  return `/api/v1/games/${encodeURIComponent(slug)}/image`;
}

export interface InvalidField {
  field: string;
  message: string;
}

/** The hub refused. `code` is stable, see ARCHITECTURE.md 10. */
export class HubError extends Error {
  constructor(
    readonly code: string,
    /** Everything that is wrong with the request, if the hub says so. */
    readonly invalidFields: InvalidField[] = [],
  ) {
    super(code);
  }
}

async function callHub(
  method: string,
  path: string,
  csrf?: Csrf,
  body?: unknown,
): Promise<Response> {
  const isFile = body instanceof Blob;
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(csrf ? { [csrf.headerName]: csrf.token } : {}),
      ...(body === undefined || isFile
        ? {}
        : { "Content-Type": "application/json" }),
    },
    ...(body === undefined
      ? {}
      : { body: isFile ? body : JSON.stringify(body) }),
  });
  if (response.ok) return response;
  const problem = (await response.json().catch(() => ({}))) as {
    code?: string;
    errors?: InvalidField[];
  };
  throw new HubError(
    problem.code ?? `STATUS_${response.status}`,
    problem.errors,
  );
}

async function readFromHub<Content>(path: string): Promise<Content> {
  return (await (await callHub("GET", path)).json()) as Content;
}

const createGamePath = (slug: string) =>
  `/developer/games/${encodeURIComponent(slug)}`;

/** Returns nothing if nobody is logged in. */
export async function getProfile(): Promise<Profile | undefined> {
  try {
    return await readFromHub<Profile>("/me");
  } catch (error) {
    if (error instanceof HubError && error.code === "UNAUTHENTICATED") return;
    throw error;
  }
}

/** Whatever is missing stays as it is. */
export async function changeProfile(
  csrf: Csrf,
  change: Schemas["ProfileChange"],
): Promise<void> {
  await callHub("PATCH", "/me", csrf, change);
}

export async function deleteProfile(csrf: Csrf): Promise<void> {
  await callHub("DELETE", "/me", csrf);
}

export async function logout(csrf: Csrf): Promise<void> {
  await callHub("POST", "/logout", csrf);
}

export function findCatalogGames(): Promise<CatalogGame[]> {
  return readFromHub("/games");
}

export function getCatalogGame(slug: string): Promise<CatalogGame> {
  return readFromHub(`/games/${encodeURIComponent(slug)}`);
}

export function findOwnGames(): Promise<GameDetails[]> {
  return readFromHub("/developer/games");
}

export async function createGame(
  csrf: Csrf,
  game: Schemas["GameCreation"],
): Promise<void> {
  await callHub("POST", "/developer/games", csrf, game);
}

export async function changeDescription(
  csrf: Csrf,
  slug: string,
  description: string,
): Promise<void> {
  const change: Schemas["GameChange"] = { description };
  await callHub("PATCH", createGamePath(slug), csrf, change);
}

export async function changeImage(
  csrf: Csrf,
  slug: string,
  image: Blob,
): Promise<void> {
  await callHub("PUT", `${createGamePath(slug)}/image`, csrf, image);
}

/** @param manifest what the developer entered, the hub checks it */
export async function submitVersion(
  csrf: Csrf,
  slug: string,
  manifest: unknown,
): Promise<VersionDetails> {
  const path = `${createGamePath(slug)}/versions`;
  const response = await callHub("POST", path, csrf, manifest);
  return (await response.json()) as VersionDetails;
}

export async function withdrawOwnVersion(
  csrf: Csrf,
  slug: string,
  version: string,
): Promise<void> {
  const path = `${createGamePath(slug)}/versions/${encodeURIComponent(version)}/withdraw`;
  await callHub("POST", path, csrf);
}

export function findSubmittedVersions(): Promise<ReviewedVersion[]> {
  return readFromHub("/admin/versions?status=SUBMITTED");
}

/** Everything that is starting or running, the oldest first. */
export function findActiveSessions(): Promise<ActiveSession[]> {
  return readFromHub("/admin/sessions");
}

export function findAllGames(): Promise<GameDetails[]> {
  return readFromHub("/admin/games");
}

export async function approveVersion(
  csrf: Csrf,
  versionId: string,
): Promise<void> {
  await callHub("POST", `/admin/versions/${versionId}/approve`, csrf);
}

export async function rejectVersion(
  csrf: Csrf,
  versionId: string,
  reason: string,
): Promise<void> {
  const rejection: Schemas["Rejection"] = { reason };
  await callHub("POST", `/admin/versions/${versionId}/reject`, csrf, rejection);
}

export async function withdrawVersion(
  csrf: Csrf,
  versionId: string,
): Promise<void> {
  await callHub("POST", `/admin/versions/${versionId}/withdraw`, csrf);
}

export async function changeGameStatus(
  csrf: Csrf,
  slug: string,
  status: GameStatus,
): Promise<void> {
  const change: Schemas["GameStatusChange"] = { status };
  const path = `/admin/games/${encodeURIComponent(slug)}/status`;
  await callHub("PUT", path, csrf, change);
}

/** With automatic updates, new images and versions of this game need no approval. */
export async function changeAutomaticUpdates(
  csrf: Csrf,
  slug: string,
  enabled: boolean,
): Promise<void> {
  const change: Schemas["AutomaticUpdatesChange"] = { enabled };
  const path = `/admin/games/${encodeURIComponent(slug)}/automatic-updates`;
  await callHub("PUT", path, csrf, change);
}

/** Everybody who can log in, by username. */
export function findAccounts(): Promise<AccountDetails[]> {
  return readFromHub("/admin/accounts");
}

export async function changeRole(
  csrf: Csrf,
  username: string,
  role: Role,
): Promise<void> {
  const change: Schemas["RoleChange"] = { role };
  const path = `/admin/accounts/${encodeURIComponent(username)}/role`;
  await callHub("PUT", path, csrf, change);
}

/**
 * Returns the code for a link that lets this person choose a new password. As
 * secret as the one of an invitation, see {@link createInvitation}.
 */
export async function createPasswordLink(
  csrf: Csrf,
  username: string,
): Promise<string> {
  const path = `/admin/accounts/${encodeURIComponent(username)}/password-reset`;
  const answer = await callHub("POST", path, csrf);
  return ((await answer.json()) as Schemas["PasswordLink"]).code;
}

/** Returns the username that the link is for. Fails if it does not work anymore. */
export async function checkPasswordLink(code: string): Promise<string> {
  const check: Schemas["PasswordResetCheck"] = { code };
  const answer = await callHub(
    "POST",
    "/password-resets/check",
    undefined,
    check,
  );
  return ((await answer.json()) as Schemas["ResetAccount"]).username;
}

/** Without a login, because the player cannot log in. */
export async function changePassword(
  newPassword: Schemas["NewPassword"],
): Promise<void> {
  await callHub("POST", "/password-resets/redeem", undefined, newPassword);
}

export function findOpenInvitations(): Promise<InvitationDetails[]> {
  return readFromHub("/admin/invitations");
}

/**
 * Returns the code for the link. The hub cannot show it again, and whoever has
 * it can create an account, so it must not be stored or logged anywhere.
 */
export async function createInvitation(
  csrf: Csrf,
  role: Role,
  forGroup: boolean,
): Promise<string> {
  const request: Schemas["InvitationRequest"] = { role, forGroup };
  const answer = await callHub("POST", "/admin/invitations", csrf, request);
  return ((await answer.json()) as Schemas["NewInvitation"]).code;
}

export async function revokeInvitation(
  csrf: Csrf,
  invitationId: string,
): Promise<void> {
  await callHub("DELETE", `/admin/invitations/${invitationId}`, csrf);
}

/** Fails if the invitation was used, revoked or has expired. */
export async function checkInvitation(code: string): Promise<void> {
  const check: Schemas["InvitationCheck"] = { code };
  await callHub("POST", "/invitations/check", undefined, check);
}

/** Without a login, because there is no account yet. */
export async function redeemInvitation(
  creation: Schemas["AccountCreation"],
): Promise<void> {
  await callHub("POST", "/invitations/redeem", undefined, creation);
}

/** @param gameSlug empty for all games together */
export function getLeaderboard(
  period: LeaderboardPeriod,
  gameSlug: string,
): Promise<Leaderboard> {
  const query = new URLSearchParams({ period });
  if (gameSlug) query.set("gameSlug", gameSlug);
  return readFromHub(`/leaderboard?${query.toString()}`);
}

export async function isShownInLeaderboards(): Promise<boolean> {
  const visibility: Schemas["LeaderboardVisibility"] =
    await readFromHub("/leaderboard/me");
  return !visibility.hidden;
}

export async function changeVisibility(
  csrf: Csrf,
  isShown: boolean,
): Promise<void> {
  const visibility: Schemas["LeaderboardVisibility"] = { hidden: !isShown };
  await callHub("PUT", "/leaderboard/me", csrf, visibility);
}

export function getAchievements(): Promise<Achievements> {
  return readFromHub("/me/achievements");
}

/** Fails if the player did not finish this session. */
export function getReward(sessionId: string): Promise<SessionReward> {
  return readFromHub(`/me/rewards/${sessionId}`);
}

export function getShop(): Promise<Shop> {
  return readFromHub("/me/shop");
}

/** Costs nothing if the player already has it. */
export async function buyItem(csrf: Csrf, item: ShopItem): Promise<void> {
  await callHub("PUT", `/me/shop/items/${item}`, csrf);
}

/** Whatever is missing is taken off. */
export async function changeLook(
  csrf: Csrf,
  look: Look,
  buyMissing = false,
): Promise<void> {
  await callHub(
    "PUT",
    buyMissing ? "/me/look?buyMissing=true" : "/me/look",
    csrf,
    look,
  );
}

/** Players who never changed their look may be missing. */
export function findLooks(userIds: string[]): Promise<Schemas["PlayerLook"][]> {
  const query = new URLSearchParams(
    userIds.map((userId) => ["userIds", userId]),
  );
  return readFromHub(`/looks?${query}`);
}

const createLobbyPath = (lobbyId: string) => `/lobbies/${lobbyId}`;

/** @param mayLeaveCurrentLobby whether the player confirmed that they leave it */
export async function createLobby(
  csrf: Csrf,
  gameSlug: string,
  mayLeaveCurrentLobby: boolean,
  privateLobby = false,
): Promise<void> {
  const creation: Schemas["LobbyCreation"] = {
    ...(privateLobby ? { privateLobby: true } : {}),
    gameSlug,
    leaveCurrentLobby: mayLeaveCurrentLobby,
  };
  await callHub("POST", "/lobbies", csrf, creation);
}

/** @param mayLeaveCurrentLobby whether the player confirmed that they leave it */
export async function joinLobby(
  csrf: Csrf,
  inviteCode: string,
  mayLeaveCurrentLobby: boolean,
): Promise<void> {
  const entry: Schemas["LobbyEntry"] = {
    inviteCode,
    leaveCurrentLobby: mayLeaveCurrentLobby,
  };
  await callHub("POST", "/lobbies/join", csrf, entry);
}

/** Where players can join without an invite code. */
export function findPublicLobbies(): Promise<PublicLobby[]> {
  return readFromHub("/lobbies");
}

/**
 * Into a public lobby, or into any one that a member called the player into.
 *
 * @param mayLeaveCurrentLobby whether the player confirmed that they leave it
 */
export async function joinLobbyWithoutCode(
  csrf: Csrf,
  lobbyId: string,
  mayLeaveCurrentLobby: boolean,
): Promise<void> {
  const entry: Schemas["PublicLobbyEntry"] = {
    leaveCurrentLobby: mayLeaveCurrentLobby,
  };
  await callHub("POST", `${createLobbyPath(lobbyId)}/join`, csrf, entry);
}

/** Only the host can do it. */
export async function changeLobbyVisibility(
  csrf: Csrf,
  lobbyId: string,
  isVisibleToAll: boolean,
): Promise<void> {
  const choice: Schemas["VisibilityChoice"] = { visibleToAll: isVisibleToAll };
  await callHub("PUT", `${createLobbyPath(lobbyId)}/visibility`, csrf, choice);
}

/** Returns nothing if the player is not in a lobby. */
export async function findCurrentLobby(): Promise<LobbyDetails | undefined> {
  try {
    return await readFromHub<LobbyDetails>("/me/lobby");
  } catch (error) {
    if (error instanceof HubError && error.code === "NOT_IN_LOBBY") return;
    throw error;
  }
}

/** Sends who calls the player into a lobby, see docs/adr/030. */
export function createPlayerSocketUrl(): string {
  return createSocketUrl("/ws/me");
}

/** Sends who is in the arcade and who is online elsewhere, see docs/adr/039. */
export function createArcadeSocketUrl(): string {
  return createSocketUrl("/ws/arcade");
}

/** Shows the others what the player does. */
export async function makeGesture(
  csrf: Csrf,
  gesture: ArcadeGesture,
): Promise<void> {
  const newGesture: Schemas["NewGesture"] = { gesture };
  await callHub("POST", "/arcade/visitors/me/gestures", csrf, newGesture);
}

/** Shows the others where the player walks. */
export async function startWalk(csrf: Csrf, walk: ArcadeWalk): Promise<void> {
  await callHub("PUT", "/arcade/visitors/me/walk", csrf, walk);
}

function createSocketUrl(path: string): string {
  const { protocol, host } = window.location;
  return `${protocol === "https:" ? "wss:" : "ws:"}//${host}${path}`;
}

/** Everybody who is online or receives calls on one of their devices. */
export function findCallablePlayers(
  lobbyId: string,
): Promise<CallablePlayer[]> {
  return readFromHub(`${createLobbyPath(lobbyId)}/callable-players`);
}

export function getPushSettings(): Promise<PushSettings> {
  return readFromHub("/me/push-subscriptions/settings");
}

export async function addPushSubscription(
  csrf: Csrf,
  subscription: Schemas["NewPushSubscription"],
): Promise<void> {
  await callHub("PUT", "/me/push-subscriptions", csrf, subscription);
}

export async function removePushSubscription(
  csrf: Csrf,
  endpoint: string,
): Promise<void> {
  const removal: Schemas["PushSubscriptionRemoval"] = { endpoint };
  await callHub("POST", "/me/push-subscriptions/removal", csrf, removal);
}

/** Does nothing if somebody has already called the player into this lobby. */
export async function callPlayer(
  csrf: Csrf,
  lobbyId: string,
  userId: string,
): Promise<void> {
  await callHub("PUT", `${createLobbyPath(lobbyId)}/calls/${userId}`, csrf);
}

export async function declineCall(csrf: Csrf, lobbyId: string): Promise<void> {
  await callHub("DELETE", `/me/calls/${lobbyId}`, csrf);
}

/** Everybody with exactly this name, except for the player themselves. */
export const findPlayers = (displayName: string): Promise<FoundPlayer[]> =>
  readFromHub(`/players?displayName=${encodeURIComponent(displayName)}`);

/** Asks somebody, or agrees if they have asked already. */
export async function addFriend(csrf: Csrf, userId: string): Promise<void> {
  await callHub("PUT", `/me/friends/${userId}`, csrf);
}

/** Ends a friendship, takes back a request or declines one. */
export async function removeFriend(csrf: Csrf, userId: string): Promise<void> {
  await callHub("DELETE", `/me/friends/${userId}`, csrf);
}

export async function isShownAsOnline(): Promise<boolean> {
  const visibility: Schemas["OnlineVisibility"] = await readFromHub(
    "/me/online-visibility",
  );
  return visibility.visible;
}

export async function changeOnlineVisibility(
  csrf: Csrf,
  isShown: boolean,
): Promise<void> {
  const visibility: Schemas["OnlineVisibility"] = { visible: isShown };
  await callHub("PUT", "/me/online-visibility", csrf, visibility);
}

/** Sends the complete lobby after every change, see docs/adr/006. */
export function createLobbySocketUrl(lobbyId: string): string {
  return createSocketUrl(`/ws/lobbies/${lobbyId}`);
}

export async function changeReady(
  csrf: Csrf,
  lobbyId: string,
  ready: boolean,
): Promise<void> {
  const change: Schemas["ReadyChange"] = { ready };
  const path = `${createLobbyPath(lobbyId)}/members/me/ready`;
  await callHub("PUT", path, csrf, change);
}

export async function leaveLobby(csrf: Csrf, lobbyId: string): Promise<void> {
  await callHub("DELETE", `${createLobbyPath(lobbyId)}/members/me`, csrf);
}

/** The removed player can never come back into this lobby. */
export async function removeMember(
  csrf: Csrf,
  lobbyId: string,
  userId: string,
): Promise<void> {
  const path = `${createLobbyPath(lobbyId)}/members/${userId}`;
  await callHub("DELETE", path, csrf);
}

/** @param userId the member who takes over */
export async function handOverHost(
  csrf: Csrf,
  lobbyId: string,
  userId: string,
): Promise<void> {
  const change: Schemas["HostChange"] = { userId };
  await callHub("PUT", `${createLobbyPath(lobbyId)}/host`, csrf, change);
}

export async function changeGame(
  csrf: Csrf,
  lobbyId: string,
  gameSlug: string,
): Promise<void> {
  const choice: Schemas["GameChoice"] = { gameSlug };
  await callHub("PUT", `${createLobbyPath(lobbyId)}/game`, csrf, choice);
}

/** Only the host can do it. The lobby then shows how the start is going. */
export async function startGame(csrf: Csrf, lobbyId: string): Promise<void> {
  await callHub("POST", `${createLobbyPath(lobbyId)}/start`, csrf);
}

/** For whoever came into the lobby after the start. */
export async function joinGame(csrf: Csrf, lobbyId: string): Promise<void> {
  await callHub("POST", `${createLobbyPath(lobbyId)}/join-game`, csrf);
}

export async function cancelSession(
  csrf: Csrf,
  sessionId: string,
): Promise<void> {
  await callHub("POST", `/sessions/${sessionId}/cancel`, csrf);
}

/**
 * Returns the address that leads into the game. It contains a one-time code, so
 * it must not be stored or logged anywhere.
 */
export async function createGameEntry(
  csrf: Csrf,
  sessionId: string,
): Promise<string> {
  const answer = await callHub("POST", `/sessions/${sessionId}/ticket`, csrf);
  return ((await answer.json()) as Schemas["GameEntry"]).address;
}

export type Showcase = Schemas["Showcase"];
export type ShowcaseChoice = Schemas["ShowcaseChoice"];

export function getShowcase(userId?: string): Promise<Showcase> {
  return readFromHub(
    userId
      ? "/players/" + encodeURIComponent(userId) + "/showcase"
      : "/me/showcase",
  );
}
export async function chooseShowcase(
  csrf: Csrf,
  choice: ShowcaseChoice,
): Promise<void> {
  await callHub("PUT", "/me/showcase", csrf, choice);
}
