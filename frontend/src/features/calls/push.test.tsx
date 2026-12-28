import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
  createEmptyAnswer,
  createProblem,
  findButton,
  getButton,
  openPage,
  startHub,
} from "../../test/hub";
import { createLobbyDetails } from "../../test/lobbies";
import { startLobbySocket } from "../../test/lobbySocket";

const settingsCall = "GET /me/push-subscriptions/settings";
const saveCall = "PUT /me/push-subscriptions";
const removalCall = "POST /me/push-subscriptions/removal";
const endpoint = "https://push.example/mia";

/** jsdom has nothing of it. Remembers what the page asked the browser for. */
function startBrowserWithPush({
  answer = "granted" as NotificationPermission,
  isSubscribed = false,
} = {}) {
  const subscription = {
    endpoint,
    toJSON: () => ({ keys: { p256dh: "key-1", auth: "secret-1" } }),
    unsubscribe: vi.fn(async () => {
      browser.subscription = null;
      return true;
    }),
  };
  const browser = {
    subscription: isSubscribed ? subscription : null,
    subscribe: vi.fn(async () => (browser.subscription = subscription)),
    register: vi.fn(async () => registration),
  };
  const registration = {
    pushManager: {
      getSubscription: async () => browser.subscription,
      subscribe: browser.subscribe,
    },
  };
  const notification = {
    permission: (isSubscribed ? "granted" : "default") as string,
    requestPermission: async () => (notification.permission = answer),
  };
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("PushManager", vi.fn());
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      register: browser.register,
      ready: Promise.resolve(registration),
      getRegistration: async () => registration,
    },
  });
  return browser;
}

function startHubWithPush() {
  const hub = startHub();
  hub.answers[settingsCall] = () => Response.json({ publicKey: "hub-key" });
  hub.answers[saveCall] = createEmptyAnswer;
  hub.answers[removalCall] = createEmptyAnswer;
  return hub;
}

const findChoice = () =>
  screen.findByRole("checkbox", { name: /^Send invitations to this device/ });

describe("the profile", () => {
  test("turns messages on for this browser", async () => {
    const browser = startBrowserWithPush();
    const hub = startHubWithPush();
    openPage("/profile");
    const choice = await findChoice();
    expect(choice).not.toBeChecked();

    fireEvent.click(choice);

    await waitFor(() => expect(choice).toBeChecked());
    expect(browser.register).toHaveBeenCalledWith("/service-worker.js");
    expect(browser.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: "hub-key",
    });
    expect(hub.bodies[saveCall]).toEqual({
      endpoint,
      publicKey: "key-1",
      authSecret: "secret-1",
    });
  });

  test("turns them off again", async () => {
    const browser = startBrowserWithPush({ isSubscribed: true });
    const hub = startHubWithPush();
    openPage("/profile");
    const choice = await findChoice();
    expect(choice).toBeChecked();

    fireEvent.click(choice);

    await waitFor(() => expect(choice).not.toBeChecked());
    expect(hub.bodies[removalCall]).toEqual({ endpoint });
    expect(browser.subscription).toBeNull();
  });

  test("explains what to do if the browser does not allow it", async () => {
    startBrowserWithPush({ answer: "denied" });
    const hub = startHubWithPush();
    openPage("/profile");
    fireEvent.click(await findChoice());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "settings of the browser",
    );
    expect(hub.calls).not.toContain(saveCall);
  });

  test("a browser without a push service is not the fault of the hub", async () => {
    const browser = startBrowserWithPush();
    browser.subscribe.mockRejectedValue(new Error("no push service"));
    startHubWithPush();
    openPage("/profile");
    fireEvent.click(await findChoice());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "cannot receive notifications at the moment",
    );
  });

  test("tells iPhones how it works there", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone Safari");
    startHub();
    openPage("/profile");
    expect(await screen.findByText(/Add to Home Screen/)).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

test("the hub learns who uses the browser now", async () => {
  startBrowserWithPush({ isSubscribed: true });
  const hub = startHubWithPush();
  openPage("/");
  await waitFor(() => expect(hub.bodies[saveCall]).toMatchObject({ endpoint }));
});

test("logging out ends the messages", async () => {
  const browser = startBrowserWithPush({ isSubscribed: true });
  const hub = startHubWithPush();
  openPage("/");
  fireEvent.click(await findButton("Log out"));
  await waitFor(() => expect(hub.calls).toContain("POST /logout"));
  expect(hub.calls.indexOf(removalCall)).toBeLessThan(
    hub.calls.indexOf("POST /logout"),
  );
  expect(browser.subscription).toBeNull();
});

describe("a notification", () => {
  const joinCall = "POST /lobbies/lobby-1/join";

  test("leads right into the lobby", async () => {
    const hub = startHub();
    const lobby = createLobbyDetails();
    startLobbySocket(lobby);
    hub.answers[joinCall] = () => Response.json(lobby);
    hub.answers["GET /me/lobby"] = () => Response.json(lobby);
    openPage("/calls/lobby-1");
    expect(
      await screen.findByRole("heading", { name: /^Members/ }),
    ).toBeInTheDocument();
    expect(hub.calls.filter((call) => call === joinCall)).toHaveLength(1);
  });

  test("says if it came too late", async () => {
    const hub = startHub();
    hub.answers[joinCall] = () => createProblem(404, "LOBBY_NOT_PUBLIC");
    openPage("/calls/lobby-1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "no longer open",
    );
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    expect(getButton("Log out")).toBeInTheDocument();
  });
});
