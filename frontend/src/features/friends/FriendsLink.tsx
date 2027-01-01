import { NavLink } from "react-router";

import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import "./friends.css";
import { usePlayerNews } from "./PlayerNewsProvider";
import { friendTexts } from "./texts";

/** In the header of every page: how many friends are here, and whether somebody asks. */
export function FriendsLink() {
  const texts = useTexts(friendTexts);
  const { news, isInterrupted } = usePlayerNews();
  // Rather nothing than something wrong.
  if (!news || isInterrupted) {
    return (
      <NavLink className="friends-link" to="/friends" aria-label={texts.title}>
        <Icon name="people" />
      </NavLink>
    );
  }
  const { friends, received } = news.friends;
  const onlineCount = friends.filter(
    ({ presence }) => presence !== "OFFLINE",
  ).length;
  const summary = texts.summary(onlineCount, received.length);
  return (
    <NavLink
      className="friends-link"
      to="/friends"
      aria-label={summary}
      title={summary}
    >
      <Icon name="people" />
      {onlineCount > 0 && <span className="online-count">{onlineCount}</span>}
      {received.length > 0 && (
        <span className="request-count">{received.length}</span>
      )}
    </NavLink>
  );
}
