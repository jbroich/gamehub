import { useId, useRef, useState } from "react";

import { defineTexts, useTexts } from "../i18n/language";
import { Icon } from "./Icon";

const linkTexts = defineTexts(
  {
    copy: "Kopieren",
    share: "Teilen",
    copied: "Der Link ist kopiert.",
    notCopied: "Bitte kopiere den Link von Hand.",
  },
  {
    copy: "Copy",
    share: "Share",
    copied: "The link has been copied.",
    notCopied: "Please copy the link by hand.",
  },
);

/** A link with a secret code, which an admin passes on by hand. */
export function LinkToShare({
  path,
  code,
  label,
  hint,
}: {
  /** The page of the hub that the link leads to. */
  path: string;
  code: string;
  label: string;
  hint: string;
}) {
  const texts = useTexts(linkTexts);
  const id = useId();
  const linkField = useRef<HTMLInputElement>(null);
  const [copyResult, setCopyResult] = useState<"copied" | "notCopied">();
  // Browsers do not send the part after the # to servers, so it is in no log.
  const link = `${window.location.origin}${path}#${code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyResult("copied");
    } catch {
      // The browser refuses, or has no clipboard for pages without https.
      setCopyResult("notCopied");
      linkField.current?.focus();
    }
  }

  async function share() {
    setCopyResult(undefined);
    try {
      await navigator.share({ title: "GameHub", url: link });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }

  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="row">
        <input
          id={id}
          ref={linkField}
          value={link}
          readOnly
          aria-describedby={`${id}-hint`}
          onFocus={(event) => event.target.select()}
        />
        <button type="button" onClick={() => void copy()}>
          <Icon name="link" />
          {texts.copy}
        </button>
        {typeof navigator.share === "function" && (
          <button type="button" onClick={() => void share()}>
            {texts.share}
          </button>
        )}
      </div>
      <p id={`${id}-hint`} className="muted">
        {hint}
      </p>
      <p role="status">{copyResult && texts[copyResult]}</p>
    </>
  );
}
