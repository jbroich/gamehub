import { useCallback } from "react";
import { Link } from "react-router";

import { getReward } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import { useLoading } from "../../ui/useLoading";
import { achievementSymbols, achievementTexts } from "./texts";

/**
 * What the last game brought. Shows nothing until the hub answers, and nothing
 * if it does not: the result is what everybody is waiting for.
 */
export function SessionReward({ sessionId }: { sessionId: string }) {
  const texts = useTexts(achievementTexts);
  const { loading } = useLoading(
    useCallback(() => getReward(sessionId), [sessionId]),
  );
  if (loading.state !== "LOADED") return null;
  const { volts, newAchievements } = loading.content;
  return (
    <div className="reward" role="status">
      <p className="amount">
        <Icon name="bolt" />
        {texts.charged(String(volts))}
      </p>
      {newAchievements.map((achievement) => (
        <p key={achievement}>
          <span aria-hidden="true">{achievementSymbols[achievement]}</span>{" "}
          {texts.newAchievement}:{" "}
          <strong>{texts.descriptions[achievement].name}</strong>
        </p>
      ))}
      <Link to="/achievements">{texts.toAchievements}</Link>
    </div>
  );
}
