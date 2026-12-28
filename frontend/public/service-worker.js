// Runs in the browser even if no page of the hub is open, and shows who calls
// the player into a lobby. It caches nothing: the hub is of no use offline.

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

const findPages = () =>
  self.clients.matchAll({ type: "window", includeUncontrolled: true });

async function showCall({ lobbyId, callerName, gameName }) {
  const pages = await findPages();
  // The page shows the call itself.
  if (pages.some((page) => page.visibilityState === "visible")) return;
  const isGerman = self.navigator.language.startsWith("de");
  await self.registration.showNotification(
    isGerman ? `${callerName} lädt dich ein` : `${callerName} invites you`,
    {
      body: isGerman
        ? `Spiel jetzt ${gameName} mit. Tippe, um in die Lobby zu kommen.`
        : `Come and play ${gameName}. Tap to get into the lobby.`,
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      // Another call into the same lobby replaces this one.
      tag: lobbyId,
      data: { path: `/calls/${lobbyId}` },
    },
  );
}

self.addEventListener("push", (event) => {
  event.waitUntil(showCall(event.data.json()));
});

async function openPage(path) {
  const [page] = await findPages();
  if (page) {
    try {
      await page.focus();
      await page.navigate(path);
      return;
    } catch {
      // Not every browser lets go of a page it did not open itself.
    }
  }
  await self.clients.openWindow(path);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openPage(event.notification.data.path));
});
