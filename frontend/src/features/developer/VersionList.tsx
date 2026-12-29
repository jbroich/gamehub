import { Fragment, useState } from "react";

import {
  withdrawOwnVersion,
  type GameDetails,
  type VersionDetails,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useListChange } from "../../login/useListChange";
import { ChangeResult } from "../../ui/ChangeResult";
import { PointInTime } from "../../ui/PointInTime";
import { WideRow, WideTable } from "../../ui/WideTable";
import { WithdrawalConfirmation } from "../../ui/WithdrawalConfirmation";
import { developerTexts } from "./texts";

export function VersionList({
  game,
  reload,
}: {
  game: GameDetails;
  reload: () => Promise<void>;
}) {
  const texts = useTexts(developerTexts);
  const { isRunning, error, done, change } = useListChange<{
    withdrawnVersion: string;
  }>(reload);
  const [versionToConfirm, setVersionToConfirm] = useState<string>();

  async function withdraw(version: string) {
    await change((csrf) => withdrawOwnVersion(csrf, game.slug, version), {
      withdrawnVersion: version,
    });
    setVersionToConfirm(undefined);
  }

  const headings = [
    texts.version,
    texts.status,
    texts.submittedAt,
    texts.containerImage,
    texts.digest,
    texts.actions,
  ];
  return (
    <section className="panel">
      <h2>{texts.versions}</h2>
      <ChangeResult error={error}>
        {done && texts.withdrawn(done.withdrawnVersion)}
      </ChangeResult>
      {game.versions.length === 0 ? (
        <p className="muted">{texts.noVersions}</p>
      ) : (
        <WideTable label={texts.versions} headings={headings}>
          {game.versions.map((version) => (
            <Fragment key={version.id}>
              <VersionRow
                version={version}
                isActive={version.version === game.activeVersion}
                isDisabled={isRunning}
                onWithdraw={() => setVersionToConfirm(version.version)}
              />
              {version.version === versionToConfirm && (
                <WideRow columnCount={headings.length}>
                  <WithdrawalConfirmation
                    game={game}
                    version={version.version}
                    isRunning={isRunning}
                    onConfirm={() => void withdraw(version.version)}
                    onCancel={() => setVersionToConfirm(undefined)}
                  />
                </WideRow>
              )}
            </Fragment>
          ))}
        </WideTable>
      )}
    </section>
  );
}

function VersionRow({
  version,
  isActive,
  isDisabled,
  onWithdraw,
}: {
  version: VersionDetails;
  isActive: boolean;
  isDisabled: boolean;
  onWithdraw: () => void;
}) {
  const texts = useTexts(developerTexts);
  return (
    <tr>
      <th scope="row">{version.version}</th>
      <td>
        <span className={`badge ${version.status.toLowerCase()}`}>
          {isActive ? texts.active : texts.versionStatus[version.status]}
        </span>
        {version.reviewNote && (
          <p className="review-note">{texts.reason(version.reviewNote)}</p>
        )}
      </td>
      <td>
        <PointInTime instant={version.submittedAt} />
      </td>
      <td>
        <code>{version.imageReference}</code>
        {version.hasPrivateImage && (
          <>
            {" "}
            <span className="badge">{texts.privateImage}</span>
          </>
        )}
      </td>
      <td>
        <code title={version.imageDigest}>
          {shortenDigest(version.imageDigest)}
        </code>
      </td>
      <td>
        {version.status === "APPROVED" && (
          <button
            type="button"
            aria-label={`${texts.withdraw}: ${version.version}`}
            disabled={isDisabled}
            onClick={onWithdraw}
          >
            {texts.withdraw}
          </button>
        )}
      </td>
    </tr>
  );
}

/** Enough to recognize it: `sha256:` and twelve characters, like Docker. */
function shortenDigest(imageDigest: string): string {
  return `${imageDigest.slice(0, 19)}…`;
}
