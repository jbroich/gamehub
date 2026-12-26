import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import type { Language } from "../api/hub";

const storageKey = "gamehub.language";

/** The same texts in every language. TypeScript notices a missing one. */
export type Translations<Texts> = Record<Language, Texts>;

export function defineTexts<Texts>(
  german: Texts,
  english: NoInfer<Texts>,
): Translations<Texts> {
  return { DE: german, EN: english };
}

/** Some browsers block the storage. The choice then lasts until reloading. */
function accessStorage<Result>(
  access: (storage: Storage) => Result,
): Result | undefined {
  try {
    return access(window.localStorage);
  } catch {
    return undefined;
  }
}

/** What a visitor chose last on this device, otherwise what the browser prefers. */
function findInitialLanguage(): Language {
  const storedLanguage = accessStorage((storage) =>
    storage.getItem(storageKey),
  );
  if (storedLanguage === "DE" || storedLanguage === "EN") return storedLanguage;
  return navigator.language.toLowerCase().startsWith("de") ? "DE" : "EN";
}

interface LanguageContextContent {
  language: Language;
  /** Only changes this device. The login takes care of the account. */
  setLanguage: (language: Language) => void;
}

const LanguageContext = createContext<LanguageContextContent>({
  language: "EN",
  setLanguage: () => undefined,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(findInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language.toLowerCase();
    accessStorage((storage) => storage.setItem(storageKey, language));
  }, [language]);

  return (
    <LanguageContext value={{ language, setLanguage }}>
      {children}
    </LanguageContext>
  );
}

export function useLanguage(): LanguageContextContent {
  return useContext(LanguageContext);
}

/** The texts of a feature in the current language. */
export function useTexts<Texts>(translations: Translations<Texts>): Texts {
  return translations[useLanguage().language];
}
