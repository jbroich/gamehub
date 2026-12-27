import { useState } from "react";

import { submitVersion } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { FileButton } from "./FileButton";
import { developerTexts } from "./texts";

export function ManifestForm({
  slug,
  isApprovalNeeded,
  reload,
}: {
  slug: string;
  isApprovalNeeded: boolean;
  reload: () => Promise<void>;
}) {
  const texts = useTexts(developerTexts);
  const { isRunning, error, run, clearError } = useAction();
  const [manifestText, setManifestText] = useState("");
  /** Where the browser stumbled over the JSON, in its own words. */
  const [syntaxError, setSyntaxError] = useState<string>();
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isWrong = error !== undefined || syntaxError !== undefined;

  function changeManifestText(newManifestText: string) {
    setManifestText(newManifestText);
    setSyntaxError(undefined);
    setIsSubmitted(false);
    clearError();
  }

  async function submit() {
    let manifest: unknown;
    try {
      manifest = JSON.parse(manifestText);
    } catch (parseError) {
      setSyntaxError((parseError as SyntaxError).message);
      return;
    }
    const hasWorked = await run(async (csrf) => {
      await submitVersion(csrf, slug, manifest);
      await reload();
    });
    if (!hasWorked) return;
    changeManifestText("");
    setIsSubmitted(true);
  }

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2>{texts.submitTitle}</h2>
      <label htmlFor="manifest">{texts.manifest}</label>
      <textarea
        id="manifest"
        className="code"
        rows={12}
        spellCheck={false}
        value={manifestText}
        // What is being checked should not change in the meantime.
        readOnly={isRunning}
        aria-invalid={isWrong}
        aria-describedby={
          isWrong ? "manifest-hint manifest-error" : "manifest-hint"
        }
        onChange={(event) => changeManifestText(event.target.value)}
      />
      <p id="manifest-hint" className="muted">
        {texts.manifestHint(slug)}
      </p>
      {error && <ErrorMessage id="manifest-error" error={error} />}
      {syntaxError !== undefined && (
        <div id="manifest-error" className="error" role="alert">
          <p>
            {texts.notJson} <code lang="en">{syntaxError}</code>
          </p>
        </div>
      )}
      <div className="row">
        <FileButton
          id="manifest-file"
          label={texts.chooseManifest}
          accept=".json,application/json"
          isDisabled={isRunning}
          describedBy="manifest-hint"
          onChoose={(file) => void file.text().then(changeManifestText)}
        />
        <button type="submit" disabled={isRunning}>
          {texts.submit}
        </button>
      </div>
      {isRunning && <p role="status">{texts.submitting}</p>}
      {isSubmitted && (
        <p role="status">
          {isApprovalNeeded ? texts.submitted : texts.submittedAndActive}
        </p>
      )}
    </form>
  );
}
