import { useRef, useState } from "react";

import { useTexts } from "../../i18n/language";
import { lobbyTexts } from "./texts";

export function InvitePanel({ inviteCode }: { inviteCode: string }) {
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

  return (
    <section className="panel">
      <h2>{texts.invite}</h2>
      <p className="muted">{texts.inviteCode}</p>
      <p className="invite-code">
        <code>{inviteCode}</code>
      </p>
      <label htmlFor="invite-link">{texts.inviteLink}</label>
      <input
        id="invite-link"
        ref={linkField}
        value={inviteLink}
        readOnly
        onFocus={(event) => event.target.select()}
      />
      <div className="row">
        <button
          type="button"
          onClick={() => void copy(inviteCode, "codeCopied")}
        >
          {texts.copyCode}
        </button>
        <button
          type="button"
          onClick={() => void copy(inviteLink, "linkCopied")}
        >
          {texts.copyLink}
        </button>
      </div>
      <p role="status">{copyResult && texts[copyResult]}</p>
    </section>
  );
}
