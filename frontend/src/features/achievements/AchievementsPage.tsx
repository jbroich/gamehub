import { useState, type ReactNode } from "react";

import {
  getAchievements,
  type AchievementDetails,
  type PlayedGame,
} from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { useLogin } from "../../login/LoginProvider";
import { RequireLogin } from "../../login/RequireLogin";
import { Icon, type IconName } from "../../ui/Icon";
import { PointInTime } from "../../ui/PointInTime";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import "./achievements.css";
import {
  achievementSymbols,
  achievementTexts,
  gameAchievementSymbol,
} from "./texts";

const filters = ["ALL", "ACHIEVED", "MISSING"] as const;
type Filter = (typeof filters)[number];

const isShown = (filter: Filter, achievedAt: string | undefined) =>
  filter === "ALL" || (filter === "ACHIEVED") === (achievedAt !== undefined);

const countAchieved = (achievements: { achievedAt?: string }[]) =>
  achievements.filter(({ achievedAt }) => achievedAt).length;

export function AchievementsPage() {
  const texts = useTexts(achievementTexts);
  const { login } = useLogin();
  const [filter, setFilter] = useState<Filter>("ALL");
  return (
    <>
      <div className="heading">
        <h1>{texts.title}</h1>
        {login.state === "LOGGED_IN" && (
          <div className="split" role="group" aria-label={texts.filter}>
            {filters.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={choice === filter}
                onClick={() => setFilter(choice)}
              >
                {texts[choice]}
              </button>
            ))}
          </div>
        )}
      </div>
      <RequireLogin>{() => <OwnAchievements filter={filter} />}</RequireLogin>
    </>
  );
}

function OwnAchievements({ filter }: { filter: Filter }) {
  const texts = useTexts(achievementTexts);
  const { language } = useLanguage();
  const loading = useLoading(getAchievements);
  return (
    <LoadedContent {...loading}>
      {({ volts, achievements, voltsPerGameAchievement, games }) => (
        <>
          <p className="muted">
            {texts.achieved(countAchieved(achievements), achievements.length)} ·{" "}
            {texts.earned(new Intl.NumberFormat(language).format(volts))}
          </p>
          <AchievementBoard>
            {achievements
              .filter(({ achievedAt }) => isShown(filter, achievedAt))
              .map((details) => (
                <HubAchievement key={details.achievement} details={details} />
              ))}
          </AchievementBoard>
          {games.map((game) => (
            <GameAchievements
              key={game.slug}
              game={game}
              volts={voltsPerGameAchievement}
              filter={filter}
            />
          ))}
          <p className="muted achievement-note">{texts.explanation}</p>
        </>
      )}
    </LoadedContent>
  );
}

function AchievementBoard({ children }: { children: ReactNode[] }) {
  const texts = useTexts(achievementTexts);
  if (children.length === 0) {
    return <p className="empty">{texts.nothing}</p>;
  }
  return <ul className="board achievements">{children}</ul>;
}

function HubAchievement({ details }: { details: AchievementDetails }) {
  const texts = useTexts(achievementTexts);
  const { achievement, volts, progress, target, achievedAt } = details;
  const { name, how } = texts.descriptions[achievement];
  return (
    <Achievement
      symbol={achievementSymbols[achievement]}
      name={name}
      description={how}
      volts={volts}
      achievedAt={achievedAt}
    >
      {!achievedAt && target > 1 && (
        <p className="muted">
          <progress value={progress} max={target} aria-label={name} />{" "}
          {texts.progress(progress, target)}
        </p>
      )}
    </Achievement>
  );
}

/** Name and description come from the developer and exist in one language. */
function GameAchievements({
  game,
  volts,
  filter,
}: {
  game: PlayedGame;
  volts: number;
  filter: Filter;
}) {
  const texts = useTexts(achievementTexts);
  return (
    <section>
      <div className="heading">
        <h2>{texts.ofGame(game.name)}</h2>
      </div>
      <p className="muted">
        {texts.achieved(
          countAchieved(game.achievements),
          game.achievements.length,
        )}
        {". "}
        {texts.gameExplanation(volts)}
      </p>
      <AchievementBoard>
        {game.achievements
          .filter(({ achievedAt }) => isShown(filter, achievedAt))
          .map(({ id, name, description, achievedAt }) => (
            <Achievement
              key={id}
              symbol={gameAchievementSymbol}
              name={name}
              description={description}
              volts={volts}
              achievedAt={achievedAt}
            />
          ))}
      </AchievementBoard>
    </section>
  );
}

function Achievement({
  symbol,
  name,
  description,
  volts,
  achievedAt,
  children,
}: {
  symbol: IconName;
  name: string;
  description: string;
  volts: number;
  achievedAt: string | undefined;
  /** What is still missing. */
  children?: ReactNode;
}) {
  const texts = useTexts(achievementTexts);
  return (
    <li>
      <span className={achievedAt ? "medal" : "medal locked"}>
        <Icon name={achievedAt ? symbol : "lock"} />
      </span>
      <div>
        <h3>{name}</h3>
        <p className="muted">{description}</p>
        {achievedAt ? (
          <p className="muted">
            {texts.achievedOn}: <PointInTime instant={achievedAt} />
          </p>
        ) : (
          (children ?? <span className="visually-hidden">{texts.locked}</span>)
        )}
      </div>
      <span className="end">
        {achievedAt && <Icon name="check" />} <Icon name="bolt" />
        {volts}
        <span className="visually-hidden"> {texts.unit}</span>
      </span>
    </li>
  );
}
