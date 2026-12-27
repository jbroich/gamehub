import { Fragment, useState } from "react";

import {
  changeAutomaticUpdates,
  changeGameStatus,
  withdrawVersion,
  type GameDetails,
  type GameStatus,
  type VersionDetails,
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
type Question =
  | { about: "DISABLE"; slug: string }
  | { about: "UPDATES"; slug: string }
  | { about: "WITHDRAW"; slug: string; version: VersionDetails };

const findActiveVersion = (game: GameDetails) =>
  game.versions.find(({ version }) => version === game.activeVersion);

/** Another version may have become active since the question was asked. */
const isStillAsked = (question: Question | undefined, game: GameDetails) =>
  question?.slug === game.slug &&
  (question.about !== "WITHDRAW" ||
    question.version.id === findActiveVersion(game)?.id);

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

  async function changeUpdates(slug: string, enabled: boolean) {
    await change((csrf) => changeAutomaticUpdates(csrf, slug, enabled), {
      what: enabled ? "updatesOn" : "updatesOff",
      subject: slug,
    });
    setQuestion(undefined);
  }

  async function withdraw(slug: string, version: VersionDetails) {
    await change((csrf) => withdrawVersion(csrf, version.id), {
      what: "withdrawn",
      subject: `${slug} ${version.version}`,
    });
    setQuestion(undefined);
  }

  function askToWithdraw(game: GameDetails) {
    const version = findActiveVersion(game);
    if (version) setQuestion({ about: "WITHDRAW", slug: game.slug, version });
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
              onWithdraw={() => askToWithdraw(game)}
              onUpdatesOn={() =>
                setQuestion({ about: "UPDATES", slug: game.slug })
              }
              onUpdatesOff={() => void changeUpdates(game.slug, false)}
            />
            {question && isStillAsked(question, game) && (
              <WideRow columnCount={headings.length}>
                {question.about === "UPDATES" && (
                  <Confirmation
                    confirmLabel={texts.updatesOn}
                    isRunning={isRunning}
                    onConfirm={() => void changeUpdates(game.slug, true)}
                    onCancel={() => setQuestion(undefined)}
                  >
                    {texts.updatesWarning(game.slug)}
                  </Confirmation>
                )}
                {question.about === "DISABLE" && (
                  <Confirmation
                    confirmLabel={texts.disable}
                    isRunning={isRunning}
                    onConfirm={() => void changeStatus(game.slug, "DISABLED")}
                    onCancel={() => setQuestion(undefined)}
                  >
                    {texts.disableWarning(game.slug)}
                  </Confirmation>
                )}
                {question.about === "WITHDRAW" && (
                  <WithdrawalConfirmation
                    game={game}
                    version={question.version.version}
                    isRunning={isRunning}
                    onConfirm={() => void withdraw(game.slug, question.version)}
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
  onUpdatesOn,
  onUpdatesOff,
}: {
  game: GameDetails;
  isDisabled: boolean;
  onDisable: () => void;
  onEnable: () => void;
  onWithdraw: () => void;
  onUpdatesOn: () => void;
  onUpdatesOff: () => void;
}) {
  const texts = useTexts(adminTexts);
  const isGameDisabled = game.status === "DISABLED";
  const statusAction = isGameDisabled ? texts.enable : texts.disable;
  const updatesAction = game.automaticUpdates
    ? texts.updatesOff
    : texts.updatesOn;
  return (
    <tr>
      <th scope="row">{game.slug}</th>
      <td>{game.developerName ?? texts.noDeveloper}</td>
      <td>
        <span className={isGameDisabled ? "badge rejected" : "badge"}>
          {texts.gameStatus[game.status]}
        </span>
        {game.automaticUpdates && (
          <>
            {" "}
            <span className="badge">{texts.automaticUpdates}</span>
          </>
        )}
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
          <button
            type="button"
            aria-label={`${updatesAction}: ${game.slug}`}
            disabled={isDisabled}
            onClick={game.automaticUpdates ? onUpdatesOff : onUpdatesOn}
          >
            {updatesAction}
          </button>
        </div>
      </td>
    </tr>
  );
}
