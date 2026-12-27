import { useLayoutEffect, useState } from "react";
import { defineTexts, useTexts } from "../i18n/language";
import { Icon } from "./Icon";

const themeTexts = defineTexts(
  { dark: "Dunkles Design aktivieren", light: "Helles Design aktivieren" },
  { dark: "Switch to dark mode", light: "Switch to light mode" },
);

const storageKey = "gamehub.theme";
type Theme = "light" | "dark";

function readTheme(): Theme | undefined {
  try {
    const savedTheme = window.localStorage.getItem(storageKey);
    if (savedTheme === "light" || savedTheme === "dark") return savedTheme;
  } catch {
    // Browsers can deny storage even when the page itself is accessible.
  }
  return undefined;
}

export function ThemeSwitch() {
  const texts = useTexts(themeTexts);
  const [preference, setPreference] = useState(readTheme);
  const [system] = useState(() =>
    window.matchMedia?.("(prefers-color-scheme: dark)"),
  );
  const [systemDark, setSystemDark] = useState(system?.matches ?? false);
  const theme = preference ?? (systemDark ? "dark" : "light");
  const nextTheme = theme === "dark" ? "light" : "dark";

  useLayoutEffect(() => {
    if (!system) return;
    function followSystem(event: MediaQueryListEvent) {
      setSystemDark(event.matches);
    }
    system.addEventListener("change", followSystem);
    return () => system.removeEventListener("change", followSystem);
  }, [system]);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  function switchTheme() {
    setPreference(nextTheme);
    try {
      window.localStorage.setItem(storageKey, nextTheme);
    } catch {
      // The preference still applies until the next reload.
    }
  }

  return (
    <button
      type="button"
      className="theme-switch"
      aria-label={texts[nextTheme]}
      title={texts[nextTheme]}
      onClick={switchTheme}
    >
      <Icon name={nextTheme === "light" ? "sun" : "moon"} />
    </button>
  );
}
