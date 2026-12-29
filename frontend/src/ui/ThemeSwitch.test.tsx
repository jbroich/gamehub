import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ThemeSwitch } from "./ThemeSwitch";

test("the hub is dark until a choice, which survives a reload", () => {
  // Whatever the system prefers.
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const { unmount } = render(<ThemeSwitch />);
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");

  fireEvent.click(screen.getByRole("button", { name: "Light mode" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
  expect(localStorage.getItem("gamehub.theme")).toBe("light");

  unmount();
  render(<ThemeSwitch />);
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
  fireEvent.click(screen.getByRole("button", { name: "Dark mode" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(localStorage.getItem("gamehub.theme")).toBe("dark");
});

test("blocked storage still allows a theme change", () => {
  const storage = vi
    .spyOn(window, "localStorage", "get")
    .mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
  try {
    render(<ThemeSwitch />);
    fireEvent.click(screen.getByRole("button", { name: "Light mode" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  } finally {
    storage.mockRestore();
  }
});
