import { useCallback, useState } from "react";
import { Link } from "react-router";
import {
  chooseShowcase,
  findCatalogGames,
  getAchievements,
  getShowcase,
  type Look,
  type ShowcaseChoice,
} from "../../api/hub";
import { defineTexts, useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { ChangeResult } from "../../ui/ChangeResult";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import "../achievements/achievements.css";
import { achievementSymbols, achievementTexts } from "../achievements/texts";
import { FriendChoice } from "../friends/FriendChoice";
import { PlayerScene } from "../shop/PlayerLane";
import { PlayerName, PlayerTitle } from "../shop/PlayerLook";
import { Dialog } from "../../ui/Dialog";
import { Icon } from "../../ui/Icon";
import "./profile.css";

const showcaseTexts = defineTexts(
  {
    heading: "Meine Spielerkarte",
    hint: "Angemeldete Spieler können in der Lobby auf deinen Namen klicken. Wähle, was deine Karte zeigt. Dein Look in der Lobby und der Rangliste bleibt sichtbar.",
    share: "Look auf der Karte zeigen",
    favorite: "Lieblingsspiel",
    hidden: "Nicht anzeigen",
    awards: "Ausgewählte Erfolge",
    save: "Spielerkarte speichern",
    saved: "Spielerkarte gespeichert",
    empty: "Keine Angaben geteilt.",
    open: (name: string) => "Spielerkarte von " + name,
  },
  {
    heading: "My player card",
    hint: "Signed-in players can click your name in the lobby. Choose what appears on your card. Your lobby and leaderboard look stays visible.",
    share: "Show outfit on card",
    favorite: "Favorite game",
    hidden: "Hide",
    awards: "Featured achievements",
    save: "Save player card",
    saved: "Player card saved",
    empty: "No shared details.",
    open: (name: string) => "Player card of " + name,
  },
);

async function loadChoices() {
  const [card, games, progress] = await Promise.all([
    getShowcase(),
    findCatalogGames(),
    getAchievements(),
  ]);
  return {
    card,
    games,
    earned: progress.achievements.filter((item) => item.achievedAt),
  };
}

export function ShowcaseSettings() {
  const texts = useTexts(showcaseTexts);
  const [editing, setEditing] = useState(false);
  return (
    <section className="panel">
      <button
        type="button"
        aria-expanded={editing}
        onClick={() => setEditing(!editing)}
      >
        {texts.heading}
      </button>
      {editing && <SettingsLoader />}
    </section>
  );
}
function SettingsLoader() {
  const loading = useLoading(loadChoices);
  return (
    <LoadedContent {...loading}>
      {(options) => <Choices {...options} />}
    </LoadedContent>
  );
}
function Choices({
  card,
  games,
  earned,
}: Awaited<ReturnType<typeof loadChoices>>) {
  const texts = useTexts(showcaseTexts);
  const { descriptions } = useTexts(achievementTexts);
  const { isRunning, run, error, clearError } = useAction();
  const [saved, setSaved] = useState(false);
  const [choice, setChoice] = useState<ShowcaseChoice>({
    shareLook: !!card.look,
    favoriteGame: card.favoriteGame,
    achievements: card.achievements,
  });
  function change(next: ShowcaseChoice) {
    clearError();
    setSaved(false);
    setChoice(next);
  }
  return (
    <form
      className="showcase-settings"
      onSubmit={(event) => {
        event.preventDefault();
        void run((csrf) => chooseShowcase(csrf, choice)).then(setSaved);
      }}
    >
      <p>{texts.hint}</p>
      <fieldset disabled={isRunning}>
        <label>
          <input
            type="checkbox"
            checked={choice.shareLook}
            onChange={(event) =>
              change({ ...choice, shareLook: event.target.checked })
            }
          />
          {texts.share}
        </label>
        <label>
          {texts.favorite}
          <select
            value={choice.favoriteGame ?? ""}
            onChange={(event) =>
              change({
                ...choice,
                favoriteGame: event.target.value || undefined,
              })
            }
          >
            <option value="">{texts.hidden}</option>
            {games.map((game) => (
              <option key={game.slug} value={game.slug}>
                {game.name}
              </option>
            ))}
          </select>
        </label>
        {earned.length > 0 && <h3>{texts.awards}</h3>}
        {earned.map(({ achievement }) => (
          <label key={achievement}>
            <input
              type="checkbox"
              checked={choice.achievements.includes(achievement)}
              onChange={(event) =>
                change({
                  ...choice,
                  achievements: event.target.checked
                    ? [...choice.achievements, achievement]
                    : choice.achievements.filter(
                        (current) => current !== achievement,
                      ),
                })
              }
            />
            {descriptions[achievement].name}
          </label>
        ))}
        <button type="submit">{texts.save}</button>
      </fieldset>
      <ChangeResult error={error}>{saved && texts.saved}</ChangeResult>
    </form>
  );
}

export function PlayerCard({
  userId,
  name,
  look,
}: {
  userId: string;
  name: string;
  look?: Look;
}) {
  const texts = useTexts(showcaseTexts);
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={texts.open(name)}
        aria-haspopup="dialog"
        className="card-link"
        onClick={() => setOpen(true)}
      >
        <PlayerName name={name} look={look} />
      </button>
      {isOpen && (
        <Dialog
          title={name}
          className="player-card"
          onClose={() => setOpen(false)}
        >
          <SharedDetails userId={userId} />
          <FriendChoice userId={userId} name={name} />
        </Dialog>
      )}
    </>
  );
}

function SharedDetails({ userId }: { userId: string }) {
  const texts = useTexts(showcaseTexts);
  const { descriptions } = useTexts(achievementTexts);
  const loading = useLoading(
    useCallback(async () => {
      const card = await getShowcase(userId);
      const game = card.favoriteGame
        ? (await findCatalogGames()).find(
            (game) => game.slug === card.favoriteGame,
          )
        : undefined;
      return { card, game };
    }, [userId]),
  );
  return (
    <LoadedContent {...loading}>
      {({ card, game }) => (
        <>
          {card.look && (
            <>
              <div className="card-scene">
                <PlayerScene look={card.look} />
              </div>
              <p>
                <PlayerTitle look={card.look} />
              </p>
            </>
          )}
          {game && (
            <p>
              {texts.favorite}:{" "}
              <Link to={"/games/" + game.slug}>{game.name}</Link>
            </p>
          )}
          {card.achievements.length > 0 && (
            <>
              <h3>{texts.awards}</h3>
              <ul className="board">
                {card.achievements.map((achievement) => (
                  <li key={achievement}>
                    <span className="medal">
                      <Icon name={achievementSymbols[achievement]} />
                    </span>
                    {descriptions[achievement].name}
                  </li>
                ))}
              </ul>
            </>
          )}
          {!game && !card.look && !card.achievements.length && (
            <p>{texts.empty}</p>
          )}
        </>
      )}
    </LoadedContent>
  );
}
