import { useRef, useState } from "react";

import {
  createInvitation,
  findOpenInvitations,
  revokeInvitation,
  type InvitationDetails,
  type Role,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { useListChange } from "../../login/useListChange";
import { ChangeResult } from "../../ui/ChangeResult";
import { Icon } from "../../ui/Icon";
import { PointInTime } from "../../ui/PointInTime";
import { EmptyMessage, LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { WideTable } from "../../ui/WideTable";
import { invitationsTexts } from "./texts";

export function InvitationsPage() {
  const texts = useTexts(invitationsTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin role="ADMIN">{() => <Invitations />}</RequireLogin>
    </>
  );
}

/** The one with the fewest rights comes first and is chosen at the start. */
const roles: Role[] = ["PLAYER", "DEVELOPER", "ADMIN"];

function Invitations() {
  const texts = useTexts(invitationsTexts);
  const openInvitations = useLoading(findOpenInvitations);
  const { isRunning, error, done, change } = useListChange<{
    what: "created" | "revoked";
  }>(openInvitations.reload);
  /** Only here, because the hub does not know it anymore. */
  const [newCode, setNewCode] = useState<string>();

  const [role, setRole] = useState<Role>("PLAYER");

  async function create() {
    setNewCode(undefined);
    await change(
      async (csrf) => {
        setNewCode(await createInvitation(csrf, role));
      },
      { what: "created" },
    );
    // Nobody should invite a second admin by accident.
    setRole("PLAYER");
  }

  async function revoke(invitationId: string) {
    // It may be the one that is about to be revoked.
    setNewCode(undefined);
    await change((csrf) => revokeInvitation(csrf, invitationId), {
      what: "revoked",
    });
  }

  return (
    <>
      <div className="panel">
        <p>{texts.explanation}</p>
        <fieldset className="role-choice" disabled={isRunning}>
          <legend>{texts.role}</legend>
          {roles.map((choice) => (
            <label key={choice}>
              <input
                type="radio"
                name="role"
                value={choice}
                checked={role === choice}
                aria-describedby={`about-${choice}`}
                onChange={() => setRole(choice)}
              />
              <span>
                {texts.roles[choice]}
                <span id={`about-${choice}`} className="muted">
                  {texts.aboutRoles[choice]}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {role === "ADMIN" && (
          <p className="waiting" role="status">
            {texts.adminWarning}
          </p>
        )}
        <button
          type="button"
          className="primary"
          disabled={isRunning}
          onClick={() => void create()}
        >
          {texts.create}
        </button>
        <ChangeResult error={error}>
          {done && texts.done[done.what]}
        </ChangeResult>
        {newCode !== undefined && <NewLink key={newCode} code={newCode} />}
      </div>
      <section className="admin-section">
        <h2>{texts.openTitle}</h2>
        <LoadedContent {...openInvitations}>
          {(invitations) => (
            <OpenInvitations
              invitations={invitations}
              isDisabled={isRunning}
              onRevoke={(invitationId) => void revoke(invitationId)}
            />
          )}
        </LoadedContent>
      </section>
    </>
  );
}

function NewLink({ code }: { code: string }) {
  const texts = useTexts(invitationsTexts);
  const linkField = useRef<HTMLInputElement>(null);
  const [copyResult, setCopyResult] = useState<"copied" | "notCopied">();
  // Browsers do not send the part after the # to servers, so it is in no log.
  const link = `${window.location.origin}/invitation#${code}`;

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
      <label htmlFor="new-link">{texts.newLink}</label>
      <div className="row">
        <input
          id="new-link"
          ref={linkField}
          value={link}
          readOnly
          aria-describedby="new-link-hint"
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
      <p id="new-link-hint" className="muted">
        {texts.newLinkHint}
      </p>
      <p role="status">{copyResult && texts[copyResult]}</p>
    </>
  );
}

function OpenInvitations({
  invitations,
  isDisabled,
  onRevoke,
}: {
  invitations: InvitationDetails[];
  isDisabled: boolean;
  onRevoke: (invitationId: string) => void;
}) {
  const texts = useTexts(invitationsTexts);
  if (invitations.length === 0) {
    return (
      <EmptyMessage>
        <p>{texts.nothingOpen}</p>
      </EmptyMessage>
    );
  }
  return (
    <div className="panel">
      <WideTable
        label={texts.openTitle}
        headings={[texts.createdAt, texts.role, texts.expiresAt, texts.actions]}
      >
        {invitations.map(({ id, role, createdAt, expiresAt }) => (
          <tr key={id}>
            <th scope="row" id={`created-${id}`}>
              <PointInTime instant={createdAt} />
            </th>
            <td>{texts.roles[role]}</td>
            <td>
              <PointInTime instant={expiresAt} />
            </td>
            <td>
              <button
                type="button"
                id={`revoke-${id}`}
                aria-labelledby={`revoke-${id} created-${id}`}
                disabled={isDisabled}
                onClick={() => onRevoke(id)}
              >
                {texts.revoke}
              </button>
            </td>
          </tr>
        ))}
      </WideTable>
    </div>
  );
}
