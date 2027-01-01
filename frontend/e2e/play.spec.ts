import { expect, test, type Browser, type Page } from "@playwright/test";

// A published game. The hub knows nothing about it until this test adds it.
import game from "./quiz-manifest.json" with { type: "json" };

/** Otherwise, the players of one test would still be online in the next one. */
test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close();
});

/** Every player has cookies of their own, like on their own device. */
async function logIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  // Leads to the login right away.
  await page.goto("/");
  await enterCredentials(page, username);
  await openAccountMenu(page);
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible();
  await page.keyboard.press("Escape");
  return page;
}

const openAccountMenu = (page: Page) => page.locator("header summary").click();

async function enterCredentials(page: Page, username: string) {
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(`${username}-local`);
  await page.locator("[type=submit]").click();
}

/** A developer submits the game and an admin approves it. */
async function publishGame(browser: Browser) {
  const developer = await logIn(browser, "dev");
  await openAccountMenu(developer);
  await developer.getByRole("link", { name: "Meine Spiele" }).click();
  await developer.getByLabel("Kennung").fill(game.id);
  await developer.getByLabel("Beschreibung").fill("Wer weiß mehr?");
  await developer.getByRole("button", { name: "Spiel anlegen" }).click();
  await developer.getByLabel("Manifest (JSON)").fill(JSON.stringify(game));
  await developer.getByRole("button", { name: "Einreichen" }).click();
  await expect(developer.getByText("Eingereicht. Jetzt prüft")).toBeVisible();

  const admin = await logIn(browser, "admin");
  await openAccountMenu(admin);
  await admin.getByRole("link", { name: "Freigaben" }).click();
  await admin.getByRole("button", { name: `Freigeben: ${game.id}` }).click();
  await expect(admin.getByText("ist freigegeben")).toBeVisible();
}

async function isGamePublished(page: Page): Promise<boolean> {
  const answer = await page.request.get(`/api/v1/games/${game.id}`);
  return answer.ok();
}

/** With a number if another session of the game is still there. */
const gameAddress = new RegExp(
  `^http://${game.id}(--\\d+)?\\.play\\.localhost:8088/`,
);

/** In the game, which has an address and a page of its own. */
const isInGame = (page: Page) =>
  expect(page).toHaveURL(gameAddress, { timeout: 200_000 });

/** Answers every question right away, no matter whether it is correct. */
async function answerUntilTheEnd(page: Page, answerNumber: number) {
  const answers = page.getByRole("button", { disabled: false });
  const end = page.getByRole("link", { name: "Zurück zur Lobby" });
  while (!(await end.isVisible())) {
    if ((await answers.count()) >= 4) {
      // The time for the question may be over just now.
      await answers
        .nth(answerNumber)
        .click({ timeout: 1_000 })
        .catch(() => undefined);
    }
    await page.waitForTimeout(300);
  }
  await end.click();
}

test("two players meet, play a game and see the result in their lobby", async ({
  browser,
}) => {
  const mia = await logIn(browser, "mia");
  // Only the first time, because the local database stays.
  if (!(await isGamePublished(mia))) await publishGame(browser);

  await mia.goto(`/games/${game.id}`);
  await mia.getByRole("button", { name: `Lobby öffnen: ${game.name}` }).click();
  const switchLobby = mia.getByRole("button", {
    name: "Andere Lobby verlassen",
  });
  // A new lobby starts with inviting others.
  const inviteLinkField = mia.getByLabel("Einladungslink");
  await expect(inviteLinkField.or(switchLobby)).toBeVisible();
  // From an earlier run that did not get to its end.
  if (await switchLobby.isVisible()) await switchLobby.click();
  const inviteLink = await inviteLinkField.inputValue();
  await mia.getByRole("button", { name: "Schließen" }).click();

  // Jonas is not logged in yet, but the link still leads into the lobby.
  const jonas = await (await browser.newContext()).newPage();
  await jonas.goto(inviteLink);
  await enterCredentials(jonas, "jonas");
  await expect(
    jonas
      .getByRole("heading", { name: /^Mitglieder/ })
      .or(jonas.getByRole("button", { name: "Andere Lobby verlassen" })),
  ).toBeVisible();
  const switchLobbyOfJonas = jonas.getByRole("button", {
    name: "Andere Lobby verlassen",
  });
  if (await switchLobbyOfJonas.isVisible()) await switchLobbyOfJonas.click();

  const start = mia.getByRole("button", { name: "Spiel starten" });
  await expect(start).toBeEnabled();
  await jonas.getByRole("button", { name: "Doch nicht bereit" }).click();
  await expect(start).toBeDisabled();
  await jonas.getByRole("button", { name: "Ich bin bereit" }).click();
  await start.click();

  // Nobody has to do anything to get into the game.
  await Promise.all([isInGame(mia), isInGame(jonas)]);
  await expect(mia.getByRole("heading", { level: 1 })).toHaveText("Warteraum");
  expect(mia.url()).not.toContain("ticket");

  // Jonas goes back to the lobby and returns to the running game.
  await jonas.goto("/lobby");
  await jonas.getByRole("button", { name: "Zurück ins Spiel" }).click();
  await isInGame(jonas);

  await mia.getByLabel("5", { exact: true }).check();
  await mia.getByRole("button", { name: "Spiel starten" }).click();
  await Promise.all([answerUntilTheEnd(mia, 0), answerUntilTheEnd(jonas, 1)]);

  for (const page of [mia, jonas]) {
    // One of them wins, or both do.
    await expect(
      page.getByRole("heading", { name: /(gewinnt|gewinnen)!$/ }),
    ).toBeVisible();
    await expect(page.getByText(/ Punkte$/).first()).toBeVisible();
    await page.getByRole("button", { name: "Nochmal!" }).click();
    await expect(page.locator(".lanes").getByRole("listitem")).toHaveCount(2);
  }
  await expect(mia.getByRole("heading", { name: game.name })).toBeVisible();

  // Everything is ready for the next one, and nobody blocks a later run.
  for (const page of [mia, jonas]) {
    await page.getByRole("button", { name: "Lobby verlassen" }).click();
    await page.getByRole("button", { name: "Jetzt verlassen" }).click();
    await expect(page.getByText("Du hast die Lobby verlassen.")).toBeVisible();
  }
});

test("players see each other in the arcade and choose a game there", async ({
  browser,
}) => {
  const mia = await logIn(browser, "mia");
  if (!(await isGamePublished(mia))) await publishGame(browser);
  const jonas = await logIn(browser, "jonas");

  await mia.goto("/");
  await mia.getByRole("link", { name: "In die Spielhalle" }).click();
  await mia.locator("summary", { hasText: "Leute" }).click();
  const findPlayer = (group: string) =>
    mia
      .locator("section")
      .filter({ has: mia.getByRole("heading", { name: group }) })
      .getByRole("button", { name: "Spielerkarte von jonas" });
  await expect(findPlayer("Online, aber nicht hier")).toBeVisible();

  await jonas.goto("/arcade");
  await expect(findPlayer("In der Spielhalle")).toBeVisible();

  // Walks with the keys, and the hub accepts it.
  const walk = jonas.waitForResponse(
    (answer) =>
      answer.url().endsWith("/arcade/visitors/me/walk") &&
      (answer.request().postDataJSON() as { targetZ: number }).targetZ < -10,
  );
  await jonas.getByRole("application").focus();
  await jonas.keyboard.down("ArrowUp");
  expect((await walk).status()).toBe(204);
  await jonas.keyboard.up("ArrowUp");

  // Everybody sees when somebody jumps.
  const jump = jonas.waitForResponse((answer) =>
    answer.url().endsWith("/arcade/visitors/me/gestures"),
  );
  await jonas.keyboard.press("Space");
  expect((await jump).status()).toBe(204);
  await jonas.getByRole("button", { name: "Tanzen" }).click();

  // The monitor leads to every game.
  await jonas.getByRole("button", { name: "Spiele", exact: true }).click();
  await jonas.getByRole("searchbox", { name: "Spiele suchen" }).fill(game.name);
  await jonas.locator("label", { hasText: game.name }).click();
  await expect(
    jonas.getByRole("button", { name: `Lobby öffnen: ${game.name}` }),
  ).toBeVisible();
  await jonas.getByRole("button", { name: "Schließen" }).click();
  await expect(
    jonas.getByRole("heading", { name: "Spiel aussuchen" }),
  ).toBeHidden();

  await jonas.goto("/");
  await expect(findPlayer("Online, aber nicht hier")).toBeVisible();
});

async function readOwnName(page: Page): Promise<string> {
  const profile = (await (await page.request.get("/api/v1/me")).json()) as {
    displayName: string;
  };
  return profile.displayName;
}

/** The test before may have ended in the middle. */
async function endFriendship(page: Page, otherName: string) {
  const news = (await (await page.request.get("/api/v1/me/news")).json()) as {
    friends: Record<string, { displayName: string }[]>;
  };
  const isFriend = news.friends["friends"]?.some(
    ({ displayName }) => displayName === otherName,
  );
  if (isFriend) await removeFriend(page, otherName);
}

async function removeFriend(page: Page, name: string) {
  await page
    .getByRole("button", { name: `${name} aus den Freunden entfernen` })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Entfernen", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

test("two players become friends and see when the other one leaves", async ({
  browser,
}) => {
  const mia = await logIn(browser, "mia");
  const jonas = await logIn(browser, "jonas");
  for (const page of [mia, jonas]) await page.locator(".friends-link").click();
  const nameOfMia = await readOwnName(mia);
  const nameOfJonas = await readOwnName(jonas);
  await endFriendship(mia, nameOfJonas);

  await mia.getByLabel("Name", { exact: true }).fill(nameOfJonas.toUpperCase());
  await mia.getByRole("button", { name: "Suchen" }).click();
  await mia
    .getByRole("button", { name: `${nameOfJonas} als Freund hinzufügen` })
    .click();
  await expect(mia.getByText("Anfrage gesendet")).toBeVisible();

  // Without loading the page again
  await jonas
    .getByRole("button", { name: `Anfrage von ${nameOfMia} annehmen` })
    .click();
  const rowOfJonas = mia.locator("[data-presence]", { hasText: nameOfJonas });
  const rowOfMia = jonas.locator("[data-presence]", { hasText: nameOfMia });
  await expect(rowOfJonas).toContainText("Online");
  await expect(rowOfMia).toContainText("Online");

  await jonas.close();
  await expect(rowOfJonas).toContainText("Offline", { timeout: 15_000 });

  await removeFriend(mia, nameOfJonas);
  await expect(rowOfJonas).toHaveCount(0);
});

test("every page is as wide as a phone and not wider", async ({ browser }) => {
  const mia = await logIn(browser, "mia");
  if (!(await isGamePublished(mia))) await publishGame(browser);
  await mia.setViewportSize({ width: 360, height: 740 });

  for (const address of [
    "/",
    "/arcade",
    `/games/${game.id}`,
    "/lobby",
    "/lobby/new",
    "/leaderboard",
    "/achievements",
    "/friends",
    "/shop",
    "/profile",
  ]) {
    await mia.goto(address);
    // Everything is loaded, because only the content makes a page too wide.
    await mia.waitForLoadState("networkidle");
    if (address === "/") {
      await expect(mia.getByRole("heading", { name: game.name })).toBeVisible();
    }
    expect
      .soft(
        await mia.evaluate(() => document.documentElement.scrollWidth),
        address,
      )
      .toBe(360);
  }
});

test("an admin invites a friend, who creates an account and logs in", async ({
  browser,
}) => {
  const admin = await logIn(browser, "admin");
  await openAccountMenu(admin);
  await admin.getByRole("link", { name: "Leute" }).click();
  await admin.getByRole("button", { name: "Einladung erstellen" }).click();
  const link = await admin
    .getByLabel("Link für die neue Einladung")
    .inputValue();

  const username = `gast-${Date.now().toString(36)}`;
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  await friend.getByLabel("Benutzername").fill(username);
  await friend.getByLabel("Passwort", { exact: true }).fill("correct horse");
  await friend.getByLabel("Passwort wiederholen").fill("correct horse");
  await friend.getByRole("button", { name: "Konto anlegen" }).click();
  await friend
    .getByRole("main")
    .getByRole("link", { name: "Anmelden" })
    .click();
  // Nobody can register without an invitation.
  await expect(friend.locator("#password")).toBeVisible();
  await expect(friend.getByRole("link", { name: /regist/i })).toHaveCount(0);
  await friend.locator("#username").fill(username);
  await friend.locator("#password").fill("correct horse");
  await friend.locator("[type=submit]").click();
  await expect(friend.getByRole("banner")).toContainText(username);

  // The link is used up.
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(link);
  await expect(stranger.getByRole("alert")).toContainText("gilt nicht mehr");
});
