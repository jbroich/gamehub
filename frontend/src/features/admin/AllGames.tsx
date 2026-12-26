import { Fragment, useState } from "react";

import {
  changeGameStatus,
  withdrawVersion,
  type GameDetails,
  type GameStatus,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useListChange } from "../../login/useListChange";
import { ChangeResult } from "../../ui/ChangeResult";
import { Confirmation } from "../../ui/Confirmation";
import { EmptyMessage } from "../../ui/states";
import { WideRow, WideTable } from "../../ui/WideTable";
import { WithdrawalConfirmation } from "../../ui/WithdrawalConfirmation";
import { adminTexts, type Done } from "./texts";

/** What the admin still has to confirm, and for which game. */
interface Question {
  about: "DISABLE" | "WITHDRAW";
  slug: string;
}

export function AllGames({
  games,
  reload,
}: {
  games: GameDetails[];
  reload: () => Promise<void>;
}) {
  const texts = useTexts(adminTexts);
  const { isRunning, error, done, change } = useListChange<Done>(reload);
  const [question, setQuestion] = useState<Question>();

  async function changeStatus(slug: string, status: GameStatus) {
    await change((csrf) => changeGameStatus(csrf, slug, status), {
      what: status === "DISABLED" ? "disabled" : "enabled",
      subject: slug,
    });
    setQuestion(undefined);
  }

  async function withdrawActiveVersion(game: GameDetails) {
    const activeVersion = game.versions.find(
      ({ version }) => version === game.activeVersion,
    );
    if (!activeVersion) return;
    await change((csrf) => withdrawVersion(csrf, activeVersion.id), {
      what: "withdrawn",
      subject: `${game.slug} ${activeVersion.version}`,
    });
    setQuestion(undefined);
  }

  if (games.length === 0) {
    return (
      <EmptyMessage>
        <p>{texts.noGames}</p>
      </EmptyMessage>
    );
  }

  const headings = [
    texts.slug,
    texts.developer,
    texts.status,
    texts.activeVersion,
    texts.actions,
  ];
  return (
    <div className="panel">
      <ChangeResult error={error}>
        {done && texts.done[done.what](done.subject)}
      </ChangeResult>
      <WideTable label={texts.gamesTitle} headings={headings}>
        {games.map((game) => (
          <Fragment key={game.slug}>
            <GameRow
              game={game}
              isDisabled={isRunning}
              onDisable={() =>
                setQuestion({ about: "DISABLE", slug: game.slug })
              }
              onEnable={() => void changeStatus(game.slug, "ACTIVE")}
              onWithdraw={() =>
                setQuestion({ about: "WITHDRAW", slug: game.slug })
              }
            />
            {question?.slug === game.slug && (
              <WideRow columnCount={headings.length}>
                {question.about === "DISABLE" ? (
                  <Confirmation
                    confirmLabel={texts.disable}
                    isRunning={isRunning}
                    onConfirm={() => void changeStatus(game.slug, "DISABLED")}
                    onCancel={() => setQuestion(undefined)}
                  >
                    {texts.disableWarning(game.slug)}
                  </Confirmation>
                ) : (
                  <WithdrawalConfirmation
                    game={game}
                    version={game.activeVersion}
                    isRunning={isRunning}
                    onConfirm={() => void withdrawActiveVersion(game)}
                    onCancel={() => setQuestion(undefined)}
                  />
                )}
              </WideRow>
            )}
          </Fragment>
        ))}
      </WideTable>
    </div>
  );
}

function GameRow({
  game,
  isDisabled,
  onDisable,
  onEnable,
  onWithdraw,
}: {
  game: GameDetails;
  isDisabled: boolean;
  onDisable: () => void;
  onEnable: () => void;
  onWithdraw: () => void;
}) {
  const texts = useTexts(adminTexts);
  const isGameDisabled = game.status === "DISABLED";
  const statusAction = isGameDisabled ? texts.enable : texts.disable;
  return (
    <tr>
      <th scope="row">{game.slug}</th>
      <td>{game.developerName ?? texts.noDeveloper}</td>
      <td>
        <span className={isGameDisabled ? "badge rejected" : "badge"}>
          {texts.gameStatus[game.status]}
        </span>
      </td>
      <td>{game.activeVersion || texts.noActiveVersion}</td>
      <td>
        <div className="row">
          <button
            type="button"
            aria-label={`${statusAction}: ${game.slug}`}
            disabled={isDisabled}
            onClick={isGameDisabled ? onEnable : onDisable}
          >
            {statusAction}
          </button>
          {game.activeVersion && (
            <button
              type="button"
              aria-label={`${texts.withdraw}: ${game.slug} ${game.activeVersion}`}
              disabled={isDisabled}
              onClick={onWithdraw}
            >
              {texts.withdraw}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
