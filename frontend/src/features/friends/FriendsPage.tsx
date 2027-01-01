import { useState, type ReactNode } from "react";

import {
  addFriend,
  HubError,
  removeFriend,
  type Csrf,
  type Friend,
  type FriendList,
  type Look,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { useAction } from "../../login/useAction";
import { Confirmation } from "../../ui/Confirmation";
import { Dialog } from "../../ui/Dialog";
import { EmptyMessage, ErrorMessage, LoadingMessage } from "../../ui/states";
import { PlayerCard } from "../profile/Showcase";
import { PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { FriendSearch } from "./FriendSearch";
import "./friends.css";
import { usePlayerNews } from "./PlayerNewsProvider";
import { friendTexts } from "./texts";

/** Who is a friend, who of them is online, and who would like to be one. */
export function FriendsPage() {
  const texts = useTexts(friendTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin>{() => <Friends />}</RequireLogin>
    </>
  );
}

function Friends() {
  const texts = useTexts(friendTexts);
  const { news, isInterrupted } = usePlayerNews();
  return (
    <div className="friends">
      {!news &&
        (isInterrupted ? (
          <ErrorMessage error={new HubError("UNREACHABLE")} />
        ) : (
          <LoadingMessage />
        ))}
      {news && isInterrupted && (
        <p className="error" role="alert">
          {texts.interrupted}
        </p>
      )}
      {news && <FriendGroups friendList={news.friends} />}
      <FriendSearch />
    </div>
  );
}

function FriendGroups({
  friendList: { friends, received, sent },
}: {
  friendList: FriendList;
}) {
  const texts = useTexts(friendTexts);
  const looks = useLooks(
    [...friends, ...received, ...sent].map(({ userId }) => userId),
  );
  const { isRunning, error, run } = useAction();
  const [leavingFriend, setLeavingFriend] = useState<Friend>();
  const change =
    (send: (csrf: Csrf, userId: string) => Promise<void>) => (userId: string) =>
      run((csrf) => send(csrf, userId));
  const add = change(addFriend);
  const remove = change(removeFriend);
  const onlineCount = friends.filter(
    ({ presence }) => presence !== "OFFLINE",
  ).length;

  return (
    <>
      {error && <ErrorMessage error={error} />}
      {received.length > 0 && (
        <section className="panel">
          <h2>{texts.received}</h2>
          <ul className="friend-list">
            {received.map(({ userId, displayName }) => (
              <FriendRow
                key={userId}
                userId={userId}
                name={displayName}
                look={looks[userId]}
              >
                <button
                  type="button"
                  className="primary"
                  aria-label={texts.acceptName(displayName)}
                  disabled={isRunning}
                  onClick={() => void add(userId)}
                >
                  {texts.accept}
                </button>
                <button
                  type="button"
                  aria-label={texts.declineName(displayName)}
                  disabled={isRunning}
                  onClick={() => void remove(userId)}
                >
                  {texts.decline}
                </button>
              </FriendRow>
            ))}
          </ul>
        </section>
      )}
      <section className="panel">
        <div className="friends-head">
          <h2>{texts.list}</h2>
          {friends.length > 0 && (
            <span className="muted">
              {texts.count(onlineCount, friends.length)}
            </span>
          )}
        </div>
        {friends.length === 0 && (
          <EmptyMessage>
            <p>{texts.nobody}</p>
            <p className="muted">{texts.nobodyHint}</p>
          </EmptyMessage>
        )}
        <ul className="friend-list">
          {friends.map((friend) => (
            <FriendRow
              key={friend.userId}
              userId={friend.userId}
              name={friend.displayName}
              look={looks[friend.userId]}
              presence={friend.presence}
            >
              <button
                type="button"
                className="plain"
                aria-label={texts.removeName(friend.displayName)}
                disabled={isRunning}
                onClick={() => setLeavingFriend(friend)}
              >
                {texts.remove}
              </button>
            </FriendRow>
          ))}
        </ul>
      </section>
      {sent.length > 0 && (
        <section className="panel">
          <h2>{texts.sent}</h2>
          <ul className="friend-list">
            {sent.map(({ userId, displayName }) => (
              <FriendRow
                key={userId}
                userId={userId}
                name={displayName}
                look={looks[userId]}
              >
                <button
                  type="button"
                  className="plain"
                  aria-label={texts.takeBackName(displayName)}
                  disabled={isRunning}
                  onClick={() => void remove(userId)}
                >
                  {texts.takeBack}
                </button>
              </FriendRow>
            ))}
          </ul>
        </section>
      )}
      {leavingFriend && (
        <Dialog
          title={leavingFriend.displayName}
          isLocked={isRunning}
          onClose={() => setLeavingFriend(undefined)}
        >
          <Confirmation
            confirmLabel={texts.remove}
            isRunning={isRunning}
            onConfirm={() =>
              void remove(leavingFriend.userId).then(() =>
                setLeavingFriend(undefined),
              )
            }
            onCancel={() => setLeavingFriend(undefined)}
          >
            {texts.removeQuestion(leavingFriend.displayName)}
          </Confirmation>
        </Dialog>
      )}
    </>
  );
}

function FriendRow({
  userId,
  name,
  look,
  presence,
  children,
}: {
  userId: string;
  name: string;
  look: Look | undefined;
  /** Only friends tell each other. */
  presence?: Friend["presence"];
  children: ReactNode;
}) {
  const texts = useTexts(friendTexts);
  return (
    <li data-presence={presence}>
      <PlayerPicture look={look} />
      <div className="friend">
        <PlayerCard userId={userId} name={name} look={look ?? {}} />
        {presence && <span className="presence">{texts[presence]}</span>}
      </div>
      <div className="row">{children}</div>
    </li>
  );
}
