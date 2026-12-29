import { useLayoutEffect, useState } from "react";
import { defineTexts, useTexts } from "../i18n/language";
import { Icon } from "./Icon";

const themeTexts = defineTexts(
  { dark: "Dunkles Design", light: "Helles Design" },
  { dark: "Dark mode", light: "Light mode" },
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

export function ThemeSwitch({ hasLabel = false }: { hasLabel?: boolean }) {
  const texts = useTexts(themeTexts);
  // The arcade is dark, whatever the system prefers. Light is a choice.
  const [theme, setTheme] = useState<Theme>(() => readTheme() ?? "dark");
  const nextTheme = theme === "dark" ? "light" : "dark";

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  function switchTheme() {
    setTheme(nextTheme);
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
      aria-label={hasLabel ? undefined : texts[nextTheme]}
      title={hasLabel ? undefined : texts[nextTheme]}
      onClick={switchTheme}
    >
      <Icon name={nextTheme === "light" ? "sun" : "moon"} />
      {hasLabel && texts[nextTheme]}
    </button>
  );
}
