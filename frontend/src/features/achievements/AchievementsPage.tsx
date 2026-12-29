import {
  getAchievements,
  type AchievementDetails,
  type PlayedGame,
} from "../../api/hub";
import { Link } from "react-router";
import { shopTexts } from "../shop/texts";
import { PlayerPicture } from "../shop/PlayerLook";
import { useOwnLook } from "../shop/OwnLookProvider";
import { useLanguage, useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { Icon } from "../../ui/Icon";
import { PointInTime } from "../../ui/PointInTime";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import {
  achievementSymbols,
  achievementTexts,
  gameAchievementSymbol,
} from "./texts";

export function AchievementsPage() {
  const texts = useTexts(achievementTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin>{() => <OwnAchievements />}</RequireLogin>
    </>
  );
}

function OwnAchievements() {
  const texts = useTexts(achievementTexts);
  const { language } = useLanguage();
  const loading = useLoading(getAchievements);
  const { ownLook } = useOwnLook();
  const workshop = useTexts(shopTexts);
  return (
    <LoadedContent {...loading}>
      {({ volts, achievements, voltsPerGameAchievement, games }) => (
        <>
          <section className="panel volts">
            <Link className="button arcade-action" to="/shop">
              <PlayerPicture look={ownLook} />
              {workshop.title}
            </Link>
            <p className="muted">{texts.earned}</p>
            <p className="amount">
              <Icon name="bolt" />
              {texts.volts(new Intl.NumberFormat(language).format(volts))}
            </p>
            <p className="muted">{texts.explanation}</p>
          </section>
          <h2>
            {texts.achieved(
              achievements.filter(({ achievedAt }) => achievedAt).length,
              achievements.length,
            )}
          </h2>
          <ul className="achievements">
            {achievements.map((details) => (
              <AchievementCard key={details.achievement} details={details} />
            ))}
          </ul>
          {games.map((game) => (
            <GameAchievements
              key={game.slug}
              game={game}
              volts={voltsPerGameAchievement}
            />
          ))}
        </>
      )}
    </LoadedContent>
  );
}

/** Name and description come from the developer and exist in one language. */
function GameAchievements({
  game,
  volts,
}: {
  game: PlayedGame;
  volts: number;
}) {
  const texts = useTexts(achievementTexts);
  return (
    <section>
      <h2>{texts.ofGame(game.name)}</h2>
      <p className="muted">
        {texts.achieved(
          game.achievements.filter(({ achievedAt }) => achievedAt).length,
          game.achievements.length,
        )}
        {". "}
        {texts.gameExplanation(volts)}
      </p>
      <ul className="achievements">
        {game.achievements.map(({ id, name, description, achievedAt }) => (
          <li key={id} className={achievedAt ? "panel achieved" : "panel"}>
            <span className="symbol" aria-hidden="true">
              {gameAchievementSymbol}
            </span>
            <div>
              <h3>{name}</h3>
              <p className="muted">{description}</p>
              {achievedAt && (
                <p>
                  {texts.achievedOn}: <PointInTime instant={achievedAt} />
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AchievementCard({ details }: { details: AchievementDetails }) {
  const texts = useTexts(achievementTexts);
  const { achievement, volts, progress, target, achievedAt } = details;
  const { name, how } = texts.descriptions[achievement];
  return (
    <li className={achievedAt ? "panel achieved" : "panel"}>
      <span className="symbol" aria-hidden="true">
        {achievementSymbols[achievement]}
      </span>
      <div>
        <h3>{name}</h3>
        <p className="muted">{how}</p>
        {achievedAt ? (
          <p>
            {texts.achievedOn}: <PointInTime instant={achievedAt} />
          </p>
        ) : (
          target > 1 && (
            <p>
              <progress value={progress} max={target} aria-label={name} />{" "}
              {texts.progress(progress, target)}
            </p>
          )
        )}
        <p className="worth">
          <Icon name="bolt" />
          {texts.volts(String(volts))}
        </p>
      </div>
    </li>
  );
}
