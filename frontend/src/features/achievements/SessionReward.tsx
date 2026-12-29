import { useCallback } from "react";
import { Link } from "react-router";

import { getReward } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useLoading } from "../../ui/useLoading";
import { useOwnLook } from "../shop/OwnLookProvider";
import { achievementTexts } from "./texts";

/**
 * What the last game brought. Shows nothing until the hub answers, and nothing
 * if it does not: the result is what everybody is waiting for.
 */
export function SessionReward({ sessionId }: { sessionId: string }) {
  const texts = useTexts(achievementTexts);
  const { refreshBalance } = useOwnLook();
  const { loading } = useLoading(
    useCallback(async () => {
      const reward = await getReward(sessionId);
      // The hub has counted it by now, so the header can show it as well.
      void refreshBalance();
      return reward;
    }, [sessionId, refreshBalance]),
  );
  if (loading.state !== "LOADED") return null;
  const { volts, newAchievements, newGameAchievements } = loading.content;
  return (
    <div className="reward" role="status">
      <strong>{texts.charged(String(volts))}</strong>
      {newAchievements.map((achievement) => (
        <p key={achievement}>
          {texts.newAchievement}: <b>{texts.descriptions[achievement].name}</b>
        </p>
      ))}
      {newGameAchievements.map(({ name, description }) => (
        <p key={`${name} ${description}`}>
          {texts.newAchievement}: <b>{name}</b> ({description})
        </p>
      ))}
      <p>
        <Link to="/achievements">{texts.toAchievements}</Link>
      </p>
    </div>
  );
}
