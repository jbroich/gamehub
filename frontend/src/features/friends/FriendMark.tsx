import { useTexts } from "../../i18n/language";
import { Icon } from "../../ui/Icon";
import "./friends.css";
import { friendTexts } from "./texts";

/** Behind the name of a friend, wherever others are listed as well. */
export function FriendMark() {
  const texts = useTexts(friendTexts);
  return (
    <span className="friend-mark" title={texts.mark}>
      <Icon name="heart" />
      <span className="visually-hidden">{texts.mark}</span>
    </span>
  );
}
