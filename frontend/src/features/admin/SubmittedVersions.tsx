import { useState } from "react";

import {
  approveVersion,
  rejectVersion,
  type HubError,
  type ReviewedVersion,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useListChange } from "../../login/useListChange";
import { ChangeResult } from "../../ui/ChangeResult";
import { LimitedTextArea } from "../../ui/LimitedTextArea";
import { EmptyMessage } from "../../ui/states";
import { commonTexts } from "../../ui/texts";
import { adminTexts, type Done } from "./texts";
import { VersionFacts } from "./VersionFacts";

export function SubmittedVersions({
  reviewedVersions,
  reload,
}: {
  reviewedVersions: ReviewedVersion[];
  reload: () => Promise<void>;
}) {
  const texts = useTexts(adminTexts);
  const { isRunning, error, done, change, clearError } =
    useListChange<Done>(reload);
  /** Which version is about to be rejected. */
  const [rejectedVersionId, setRejectedVersionId] = useState<string>();
  const reasonError = error?.code === "REASON_INVALID" ? error : undefined;

  async function approve({ slug, version }: ReviewedVersion) {
    await change((csrf) => approveVersion(csrf, version.id), {
      what: "approved",
      subject: `${slug} ${version.version}`,
    });
  }

  async function reject({ slug, version }: ReviewedVersion, reason: string) {
    const hasWorked = await change(
      (csrf) => rejectVersion(csrf, version.id, reason),
      { what: "rejected", subject: `${slug} ${version.version}` },
    );
    // Otherwise the reason stays there for another try.
    if (hasWorked) setRejectedVersionId(undefined);
  }

  function openRejection(versionId: string | undefined) {
    clearError();
    setRejectedVersionId(versionId);
  }

  return (
    <>
      <ChangeResult error={reasonError ? undefined : error}>
        {done && texts.done[done.what](done.subject)}
      </ChangeResult>
      {reviewedVersions.length === 0 && (
        <EmptyMessage>
          <p>{texts.nothingSubmitted}</p>
        </EmptyMessage>
      )}
      {reviewedVersions.map((reviewedVersion) => {
        const { slug, version } = reviewedVersion;
        const subject = `${slug} ${version.version}`;
        return (
          <article key={version.id} className="panel">
            <h3>
              {version.name} {version.version}
            </h3>
            <VersionFacts reviewedVersion={reviewedVersion} />
            {version.id === rejectedVersionId ? (
              <RejectionForm
                error={reasonError}
                isRunning={isRunning}
                onReject={(reason) => void reject(reviewedVersion, reason)}
                onCancel={() => openRejection(undefined)}
              />
            ) : (
              <div className="row">
                <button
                  type="button"
                  className="primary"
                  aria-label={`${texts.approve}: ${subject}`}
                  disabled={isRunning}
                  onClick={() => void approve(reviewedVersion)}
                >
                  {texts.approve}
                </button>
                <button
                  type="button"
                  aria-label={`${texts.reject}: ${subject}`}
                  disabled={isRunning}
                  onClick={() => openRejection(version.id)}
                >
                  {texts.reject}
                </button>
              </div>
            )}
          </article>
        );
      })}
    </>
  );
}

function RejectionForm({
  error,
  isRunning,
  onReject,
  onCancel,
}: {
  error: HubError | undefined;
  isRunning: boolean;
  onReject: (reason: string) => void;
  onCancel: () => void;
}) {
  const texts = useTexts(adminTexts);
  const common = useTexts(commonTexts);
  const [reason, setReason] = useState("");
  return (
    <form
      // The hub explains a missing reason in the chosen language, the browser
      // would do it in its own.
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onReject(reason);
      }}
    >
      <LimitedTextArea
        id="reason"
        label={texts.reason}
        text={reason}
        error={error}
        isRequired
        hasFocus
        onChange={setReason}
      />
      <p className="muted">{texts.reasonHint}</p>
      <div className="row">
        <button type="submit" disabled={isRunning}>
          {texts.reject}
        </button>
        <button type="button" disabled={isRunning} onClick={onCancel}>
          {common.cancel}
        </button>
      </div>
    </form>
  );
}
