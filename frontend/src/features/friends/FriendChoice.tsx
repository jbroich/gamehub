import { addFriend, removeFriend } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { Icon } from "../../ui/Icon";
import { ErrorMessage } from "../../ui/states";
import "./friends.css";
import { usePlayerNews } from "./PlayerNewsProvider";
import { friendTexts } from "./texts";

/** On the card of a player and in the results of a search. */
export function FriendChoice({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const texts = useTexts(friendTexts);
  const { news } = usePlayerNews();
  const { isRunning, error, run } = useAction();
  if (!news || news.userId === userId) return null;

  const includesPlayer = (players: { userId: string }[]) =>
    players.some((player) => player.userId === userId);
  const add = () => void run((csrf) => addFriend(csrf, userId));
  let choice;
  // The hub tells every page about the change, so there is nothing to remember.
  if (includesPlayer(news.friends.friends)) {
    choice = (
      <p role="status">
        <span className="badge ready">{texts.isFriend}</span>
      </p>
    );
  } else if (includesPlayer(news.friends.sent)) {
    choice = (
      <p role="status">
        <span className="badge">{texts.isAsked}</span>
      </p>
    );
  } else if (includesPlayer(news.friends.received)) {
    choice = (
      <>
        <p>{texts.asksYou(name)}</p>
        <div className="row">
          <button
            type="button"
            className="primary"
            aria-label={texts.acceptName(name)}
            disabled={isRunning}
            onClick={add}
          >
            {texts.accept}
          </button>
          <button
            type="button"
            aria-label={texts.declineName(name)}
            disabled={isRunning}
            onClick={() => void run((csrf) => removeFriend(csrf, userId))}
          >
            {texts.decline}
          </button>
        </div>
      </>
    );
  } else {
    choice = (
      <button
        type="button"
        aria-label={texts.addName(name)}
        disabled={isRunning}
        onClick={add}
      >
        <Icon name="addPerson" />
        {texts.add}
      </button>
    );
  }
  return (
    <div className="friend-choice">
      {choice}
      {error && <ErrorMessage error={error} />}
    </div>
  );
}
