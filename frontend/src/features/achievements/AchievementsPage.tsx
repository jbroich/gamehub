import { getAchievements, type AchievementDetails } from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { Icon } from "../../ui/Icon";
import { PointInTime } from "../../ui/PointInTime";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { achievementSymbols, achievementTexts } from "./texts";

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
  return (
    <LoadedContent {...loading}>
      {({ volts, achievements }) => (
        <>
          <section className="panel volts">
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
        </>
      )}
    </LoadedContent>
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
