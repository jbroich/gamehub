import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

// jsdom has no layout, so it cannot scroll.
window.scrollTo = () => undefined;

/** Never connects, unless a test decides what the hub sends. */
class SilentWebSocket {
  static readonly OPEN = 1;
  readonly readyState = 0;
  close() {}
}

// jsdom does not implement native dialogs.
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.open = true;
};

beforeEach(() => {
  vi.stubGlobal("WebSocket", SilentWebSocket);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

// jsdom cannot play anything, and only complains about it.
HTMLMediaElement.prototype.play = () => Promise.resolve();
HTMLMediaElement.prototype.pause = () => undefined;
