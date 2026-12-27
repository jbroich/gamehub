import { useId, useRef, useState } from "react";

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
  const [isForGroup, setIsForGroup] = useState(false);

  function chooseAudience(newIsForGroup: boolean) {
    setIsForGroup(newIsForGroup);
    // The hub refuses it, because such a link gets around too easily.
    if (newIsForGroup && role === "ADMIN") setRole("PLAYER");
  }

  async function create() {
    setNewCode(undefined);
    await change(
      async (csrf) => {
        setNewCode(await createInvitation(csrf, role, isForGroup));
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
        <div className="columns">
          <fieldset className="choices" disabled={isRunning}>
            <legend>{texts.audience}</legend>
            <Choice
              name="audience"
              label={texts.onePerson}
              description={texts.aboutOnePerson}
              isChosen={!isForGroup}
              onChoose={() => chooseAudience(false)}
            />
            <Choice
              name="audience"
              label={texts.group}
              description={texts.aboutGroup}
              isChosen={isForGroup}
              onChoose={() => chooseAudience(true)}
            />
          </fieldset>
          <fieldset className="choices" disabled={isRunning}>
            <legend>{texts.role}</legend>
            {roles
              .filter((choice) => !isForGroup || choice !== "ADMIN")
              .map((choice) => (
                <Choice
                  key={choice}
                  name="role"
                  label={texts.roles[choice]}
                  description={texts.aboutRoles[choice]}
                  isChosen={role === choice}
                  onChoose={() => setRole(choice)}
                />
              ))}
          </fieldset>
        </div>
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

function Choice({
  name,
  label,
  description,
  isChosen,
  onChoose,
}: {
  /** The same for all choices that belong together. */
  name: string;
  label: string;
  description: string;
  isChosen: boolean;
  onChoose: () => void;
}) {
  const descriptionId = useId();
  return (
    <label>
      <input
        type="radio"
        name={name}
        checked={isChosen}
        aria-describedby={descriptionId}
        onChange={onChoose}
      />
      <span>
        {label}
        <span id={descriptionId} className="muted">
          {description}
        </span>
      </span>
    </label>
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
        headings={[
          texts.createdAt,
          texts.role,
          texts.uses,
          texts.expiresAt,
          texts.actions,
        ]}
      >
        {invitations.map(
          ({ id, role, maxUses, useCount, createdAt, expiresAt }) => (
            <tr key={id}>
              <th scope="row" id={`created-${id}`}>
                <PointInTime instant={createdAt} />
              </th>
              <td>{texts.roles[role]}</td>
              <td>
                {maxUses === 1
                  ? texts.onePerson
                  : texts.usesOfGroup(useCount, maxUses)}
              </td>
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
          ),
        )}
      </WideTable>
    </div>
  );
}
