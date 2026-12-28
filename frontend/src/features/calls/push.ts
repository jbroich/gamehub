import {
  addPushSubscription,
  getPushSettings,
  HubError,
  removePushSubscription,
  type Csrf,
} from "../../api/hub";

export type PushSupport =
  | "SUPPORTED"
  /** Safari on phones only allows it for pages on the home screen. */
  | "NEEDS_HOME_SCREEN"
  | "UNSUPPORTED";

export function getPushSupport(): PushSupport {
  if (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  ) {
    return "SUPPORTED";
  }
  // Tablets call themselves a Mac, but no Mac has a touchscreen.
  const isAppleDevice =
    /iPhone|iPad/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
  return isAppleDevice ? "NEEDS_HOME_SCREEN" : "UNSUPPORTED";
}

async function findSubscription(): Promise<PushSubscription | null> {
  if (getPushSupport() !== "SUPPORTED") return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Whether this browser receives calls. Every device decides on its own. */
export async function isPushEnabled(): Promise<boolean> {
  return (
    getPushSupport() === "SUPPORTED" &&
    Notification.permission === "granted" &&
    (await findSubscription()) !== null
  );
}

async function sendToHub(csrf: Csrf, subscription: PushSubscription) {
  const { keys } = subscription.toJSON();
  await addPushSubscription(csrf, {
    endpoint: subscription.endpoint,
    publicKey: keys?.["p256dh"] ?? "",
    authSecret: keys?.["auth"] ?? "",
  });
}

async function subscribe(): Promise<PushSubscription> {
  const registration =
    await navigator.serviceWorker.register("/service-worker.js");
  await navigator.serviceWorker.ready;
  const { publicKey } = await getPushSettings();
  // From an earlier time, maybe with another key.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
}

/** Has to be called right after a click, or browsers do not ask the player. */
export async function enablePush(csrf: Csrf): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") {
    throw new HubError("PUSH_DENIED");
  }
  try {
    await sendToHub(csrf, await subscribe());
  } catch (error) {
    // Some browsers have no push service, for example without Google.
    throw error instanceof HubError ? error : new HubError("PUSH_FAILED");
  }
}

export async function disablePush(csrf: Csrf): Promise<void> {
  const subscription = await findSubscription();
  if (!subscription) return;
  await removePushSubscription(csrf, subscription.endpoint);
  await subscription.unsubscribe();
}

/**
 * Tells the hub who uses this browser now. Otherwise, it would still receive
 * the calls of whoever was logged in before.
 */
export async function renewPush(csrf: Csrf): Promise<void> {
  const subscription = await findSubscription();
  if (subscription) await sendToHub(csrf, subscription);
}
