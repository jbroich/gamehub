import { useState, type FormEvent } from "react";

import { findPlayers, type FoundPlayer } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ErrorMessage } from "../../ui/states";
import { PlayerName, PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { FriendChoice } from "./FriendChoice";
import { friendTexts } from "./texts";

/** Only for whole names, so that nobody can look through all accounts. */
export function FriendSearch() {
  const texts = useTexts(friendTexts);
  const [enteredName, setEnteredName] = useState("");
  const [result, setResult] = useState<{
    name: string;
    players: FoundPlayer[];
  }>();
  const looks = useLooks((result?.players ?? []).map(({ userId }) => userId));
  // Changes nothing, but handles errors and a lost login in the same way.
  const { isRunning, error, run } = useAction();

  function search(event: FormEvent) {
    event.preventDefault();
    const name = enteredName.trim();
    void run(async () => {
      setResult({ name, players: await findPlayers(name) });
    });
  }

  return (
    <section className="panel friend-search">
      <h2>{texts.search}</h2>
      <form onSubmit={search}>
        <label htmlFor="friend-name">{texts.name}</label>
        <div className="row">
          <input
            id="friend-name"
            required
            maxLength={40}
            autoComplete="off"
            aria-describedby="friend-name-hint"
            value={enteredName}
            onChange={(event) => setEnteredName(event.target.value)}
          />
          <button type="submit" disabled={isRunning}>
            {texts.find}
          </button>
        </div>
        <p id="friend-name-hint" className="muted">
          {texts.searchHint}
        </p>
      </form>
      {error && <ErrorMessage error={error} />}
      {/* Always there, because screen readers only notice changes in it. */}
      <div aria-live="polite">
        {!error && result && (
          <>
            {result.players.length === 0 && (
              <p>{texts.notFound(result.name)}</p>
            )}
            {result.players.length > 1 && <p>{texts.sameName}</p>}
            <ul className="friend-list">
              {result.players.map(({ userId, displayName }) => (
                <li key={userId}>
                  <PlayerPicture look={looks[userId]} />
                  <div className="friend">
                    <PlayerName name={displayName} look={looks[userId]} />
                  </div>
                  <FriendChoice userId={userId} name={displayName} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
