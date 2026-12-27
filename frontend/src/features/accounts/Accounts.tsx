import { Fragment, useState } from "react";

import {
  changeRole,
  createPasswordLink,
  findAccounts,
  type AccountDetails,
  type Role,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useListChange } from "../../login/useListChange";
import { ChangeResult } from "../../ui/ChangeResult";
import { Choice } from "../../ui/Choice";
import { focusOnce } from "../../ui/Confirmation";
import { LinkToShare } from "../../ui/LinkToShare";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { WideRow, WideTable } from "../../ui/WideTable";
import { roles, roleTexts } from "./roles";
import { accountsTexts } from "./texts";

/** Who may do what. Only admins see it. */
export function Accounts() {
  const texts = useTexts(accountsTexts);
  const accounts = useLoading(findAccounts);
  return (
    <section className="admin-section">
      <h2>{texts.title}</h2>
      <LoadedContent {...accounts}>
        {(loadedAccounts) => (
          <AccountTable accounts={loadedAccounts} reload={accounts.reload} />
        )}
      </LoadedContent>
    </section>
  );
}

function AccountTable({
  accounts,
  reload,
}: {
  accounts: AccountDetails[];
  reload: () => Promise<void>;
}) {
  const texts = useTexts(accountsTexts);
  const roleText = useTexts(roleTexts);
  const { isRunning, error, done, change } = useListChange<{
    username: string;
    /** Missing if it was about the password. */
    role?: Role;
  }>(reload);
  /** Only here, because the hub does not know it anymore. */
  const [passwordLink, setPasswordLink] = useState<{
    username: string;
    code: string;
  }>();
  const [usernameToChange, setUsernameToChange] = useState<string>();

  async function resetPassword(username: string) {
    setUsernameToChange(undefined);
    setPasswordLink(undefined);
    await change(
      async (csrf) => {
        const code = await createPasswordLink(csrf, username);
        setPasswordLink({ username, code });
      },
      { username },
    );
  }

  async function saveRole(username: string, role: Role) {
    const hasWorked = await change((csrf) => changeRole(csrf, username, role), {
      username,
      role,
    });
    if (hasWorked) setUsernameToChange(undefined);
  }

  const headings = [
    texts.username,
    texts.displayName,
    roleText.role,
    texts.actions,
  ];
  return (
    <div className="panel">
      <ChangeResult error={error}>
        {done?.role && texts.done(done.username, roleText.names[done.role])}
        {done && !done.role && texts.linkReady(done.username)}
      </ChangeResult>
      <WideTable label={texts.title} headings={headings}>
        {accounts.map((account) => (
          <Fragment key={account.username}>
            <tr>
              <th scope="row">
                {account.username}
                {account.you && ` (${texts.you})`}
              </th>
              <td>
                {account.displayName ?? (
                  <span className="muted">{texts.neverLoggedIn}</span>
                )}
              </td>
              <td>
                <span className="badge">{roleText.names[account.role]}</span>
                {!account.enabled && (
                  <>
                    {" "}
                    <span className="badge rejected">{texts.disabled}</span>
                  </>
                )}
              </td>
              <td>
                {account.you ? (
                  <span className="muted">{texts.ownRole}</span>
                ) : (
                  <div className="row">
                    <button
                      type="button"
                      aria-label={`${texts.changeRole}: ${account.username}`}
                      disabled={isRunning}
                      onClick={() => {
                        setPasswordLink(undefined);
                        setUsernameToChange(account.username);
                      }}
                    >
                      {texts.changeRole}
                    </button>
                    <button
                      type="button"
                      aria-label={`${texts.newPassword}: ${account.username}`}
                      disabled={isRunning}
                      onClick={() => void resetPassword(account.username)}
                    >
                      {texts.newPassword}
                    </button>
                  </div>
                )}
              </td>
            </tr>
            {passwordLink?.username === account.username && (
              <WideRow columnCount={headings.length}>
                <LinkToShare
                  key={passwordLink.code}
                  path="/password"
                  code={passwordLink.code}
                  label={texts.passwordLink(account.username)}
                  hint={texts.passwordLinkHint}
                />
              </WideRow>
            )}
            {usernameToChange === account.username && (
              <WideRow columnCount={headings.length}>
                <RoleForm
                  account={account}
                  isRunning={isRunning}
                  onSave={(role) => void saveRole(account.username, role)}
                  onCancel={() => setUsernameToChange(undefined)}
                />
              </WideRow>
            )}
          </Fragment>
        ))}
      </WideTable>
    </div>
  );
}

function RoleForm({
  account,
  isRunning,
  onSave,
  onCancel,
}: {
  account: AccountDetails;
  isRunning: boolean;
  onSave: (role: Role) => void;
  onCancel: () => void;
}) {
  const texts = useTexts(accountsTexts);
  const roleText = useTexts(roleTexts);
  const [newRole, setNewRole] = useState(account.role);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(newRole);
      }}
    >
      <fieldset className="choices" disabled={isRunning}>
        <legend>{texts.newRole(account.username)}</legend>
        {roles.map((role) => (
          <Choice
            key={role}
            name="new-role"
            label={roleText.names[role]}
            description={roleText.descriptions[role]}
            isChosen={newRole === role}
            onChoose={() => setNewRole(role)}
            // The question appears below the button that was pressed.
            inputRef={role === account.role ? focusOnce : undefined}
          />
        ))}
      </fieldset>
      <div className="row">
        <button type="submit" disabled={isRunning || newRole === account.role}>
          {texts.save}
        </button>
        <button type="button" disabled={isRunning} onClick={onCancel}>
          {texts.cancel}
        </button>
      </div>
    </form>
  );
}
