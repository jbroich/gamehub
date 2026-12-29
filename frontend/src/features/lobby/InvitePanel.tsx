import { useRef, useState, type ReactNode } from "react";

import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { lobbyTexts } from "./texts";

export function InvitePanel({
  inviteCode,
  children,
  callablePlayers,
}: {
  inviteCode: string;
  /** Who can come in without the link. */
  children: ReactNode;
  /** Who could come right now. */
  callablePlayers: ReactNode;
}) {
  const texts = useTexts(lobbyTexts);
  const [copyResult, setCopyResult] = useState<
    "codeCopied" | "linkCopied" | "notCopied"
  >();
  const linkField = useRef<HTMLInputElement>(null);
  const inviteLink = `${window.location.origin}/join/${inviteCode}`;

  async function copy(text: string, result: "codeCopied" | "linkCopied") {
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult(result);
    } catch {
      // The browser refuses, or has no clipboard for pages without https.
      setCopyResult("notCopied");
      linkField.current?.focus();
    }
  }

  async function share() {
    setCopyResult(undefined);
    try {
      await navigator.share({ title: "GameHub", url: inviteLink });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy(inviteLink, "linkCopied");
    }
  }

  return (
    <section id="invite-players" tabIndex={-1} className="panel invite-panel">
      <h2>{texts.invite}</h2>
      {children}
      <div className="row">
        <input
          aria-label={texts.inviteLink}
          ref={linkField}
          value={inviteLink}
          readOnly
          onFocus={(event) => event.target.select()}
        />
        <button
          type="button"
          className="primary"
          onClick={() => void copy(inviteLink, "linkCopied")}
        >
          <Icon name="link" />
          {texts.copyLink}
        </button>
        {typeof navigator.share === "function" && (
          <button type="button" onClick={() => void share()}>
            {texts.share}
          </button>
        )}
      </div>
      <details className="invite-code">
        <summary>{texts.inviteCode}</summary>
        <div className="row">
          <code>{inviteCode}</code>
          <button
            type="button"
            onClick={() => void copy(inviteCode, "codeCopied")}
          >
            {texts.copyCode}
          </button>
        </div>
      </details>
      {callablePlayers}
      <p role="status">{copyResult && texts[copyResult]}</p>
    </section>
  );
}
