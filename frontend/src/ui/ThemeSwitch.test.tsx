import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ThemeSwitch } from "./ThemeSwitch";

function setSystemDark(matches: boolean) {
  const preference = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal("matchMedia", () => preference);
  return (dark: boolean) => {
    preference.matches = dark;
    preference.dispatchEvent(
      Object.assign(new Event("change"), { matches: dark }),
    );
  };
}

test("the system controls the theme until a manual choice survives reload", () => {
  const changeSystem = setSystemDark(true);
  const { unmount } = render(<ThemeSwitch />);
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  act(() => changeSystem(false));
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
  fireEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(localStorage.getItem("gamehub.theme")).toBe("dark");
  unmount();
  render(<ThemeSwitch />);
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
  act(() => changeSystem(true));
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
  expect(localStorage.getItem("gamehub.theme")).toBe("light");
});

test("blocked storage still allows a theme change", () => {
  setSystemDark(false);
  const storage = vi
    .spyOn(window, "localStorage", "get")
    .mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
  try {
    render(<ThemeSwitch />);
    fireEvent.click(
      screen.getByRole("button", { name: "Switch to dark mode" }),
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  } finally {
    storage.mockRestore();
  }
});
