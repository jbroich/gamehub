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

beforeEach(() => {
  vi.stubGlobal("WebSocket", SilentWebSocket);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
