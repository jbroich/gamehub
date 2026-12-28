import { beforeEach, expect, test, vi } from "vitest";

// The browser runs this file on its own, so there is nothing to import.
import script from "../../../public/service-worker.js?raw";

interface WorkerEvent {
  waitUntil: (work: Promise<void>) => void;
}

const worker = {
  listeners: {} as Record<string, (event: WorkerEvent) => void>,
  addEventListener(type: string, listener: (event: WorkerEvent) => void) {
    worker.listeners[type] = listener;
  },
  navigator: { language: "de-DE" },
  registration: { showNotification: vi.fn(async () => undefined) },
  clients: {
    matchAll: vi.fn(async (): Promise<unknown[]> => []),
    openWindow: vi.fn(async () => undefined),
  },
};

/** Lets the worker handle an event like the browser, which waits for the end. */
async function dispatch(type: string, event: object) {
  let work: Promise<void> | undefined;
  worker.listeners[type]?.({
    ...event,
    waitUntil: (newWork) => (work = newWork),
  });
  await work;
}

const receiveCall = () =>
  dispatch("push", {
    data: {
      json: () => ({
        lobbyId: "lobby-1",
        callerName: "jonas",
        gameName: "Quiz Battle",
      }),
    },
  });

beforeEach(() => {
  vi.clearAllMocks();
  worker.navigator.language = "de-DE";
  worker.clients.matchAll.mockResolvedValue([]);
  new Function("self", script)(worker);
});

test("shows a call in the language of the browser", async () => {
  await receiveCall();
  expect(worker.registration.showNotification).toHaveBeenCalledWith(
    "jonas lädt dich ein",
    expect.objectContaining({
      body: expect.stringContaining("Quiz Battle") as string,
      tag: "lobby-1",
      data: { path: "/calls/lobby-1" },
    }),
  );

  worker.navigator.language = "fr-FR";
  await receiveCall();
  expect(worker.registration.showNotification).toHaveBeenLastCalledWith(
    "jonas invites you",
    expect.anything(),
  );
});

test("stays silent if the player is looking at the hub", async () => {
  worker.clients.matchAll.mockResolvedValue([{ visibilityState: "hidden" }]);
  await receiveCall();
  expect(worker.registration.showNotification).toHaveBeenCalledTimes(1);

  worker.clients.matchAll.mockResolvedValue([
    { visibilityState: "hidden" },
    { visibilityState: "visible" },
  ]);
  await receiveCall();
  expect(worker.registration.showNotification).toHaveBeenCalledTimes(1);
});

test("a tap opens the lobby, in a page that is already there if possible", async () => {
  const notification = { close: vi.fn(), data: { path: "/calls/lobby-1" } };
  await dispatch("notificationclick", { notification });
  expect(notification.close).toHaveBeenCalled();
  expect(worker.clients.openWindow).toHaveBeenCalledWith("/calls/lobby-1");

  const page = { focus: vi.fn(), navigate: vi.fn() };
  worker.clients.matchAll.mockResolvedValue([page]);
  await dispatch("notificationclick", { notification });
  expect(page.focus).toHaveBeenCalled();
  expect(page.navigate).toHaveBeenCalledWith("/calls/lobby-1");
  expect(worker.clients.openWindow).toHaveBeenCalledTimes(1);

  page.navigate.mockRejectedValue(new Error("not controlled"));
  await dispatch("notificationclick", { notification });
  expect(worker.clients.openWindow).toHaveBeenCalledTimes(2);
});
