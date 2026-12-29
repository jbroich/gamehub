import { useState } from "react";
import { Link } from "react-router";
import { findCurrentLobby, type CatalogGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { GameImage } from "../../ui/GameImage";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { lobbyTexts } from "../lobby/texts";
import { PlayerPicture } from "../shop/PlayerLook";
import { useLooks } from "../shop/useLooks";
import { catalogTexts } from "./texts";

export function HomeLobby() {
  const texts = useTexts(catalogTexts);
  const loading = useLoading(findCurrentLobby);
  const members =
    loading.loading.state === "LOADED"
      ? (loading.loading.content?.members ?? [])
      : [];
  const looks = useLooks(members.map((member) => member.userId));
  return (
    <LoadedContent {...loading}>
      {(lobby) =>
        lobby ? (
          <div className="home-lobby">
            <strong>{texts.yourLobby}</strong>
            <h2>{lobby.game.name}</h2>
            <div className="row">
              <div className="pictures">
                {members.slice(0, 5).map((member) => (
                  <PlayerPicture
                    key={member.userId}
                    look={looks[member.userId]}
                  />
                ))}
              </div>
              <span>
                {members.length} / {lobby.game.maxPlayers}
              </span>
              <Link className="button arcade-action primary" to="/lobby">
                {texts.returnLobby} →
              </Link>
            </div>
          </div>
        ) : (
          <h2>
            {texts.question} <em>{texts.highlight}</em>
          </h2>
        )
      }
    </LoadedContent>
  );
}

function showDialog(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

export function LobbyPicker({
  games,
  startLobby,
  disabled,
}: {
  games: CatalogGame[];
  startLobby: (slug: string, isPrivate: boolean) => void;
  disabled: boolean;
}) {
  const texts = useTexts(catalogTexts);
  const lobby = useTexts(lobbyTexts);
  const [open, setOpen] = useState(false);
  const [selection, select] = useState<string>();
  const [privateLobby, setPrivate] = useState(false);
  const selected = games.find((game) => game.slug === selection) ?? games[0];
  return (
    <>
      <button
        type="button"
        className="primary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        + {texts.newLobby}
      </button>
      {open && selected && (
        <dialog
          className="invite-dialog game-picker"
          aria-label={texts.newLobby}
          ref={showDialog}
          onClose={() => setOpen(false)}
        >
          <div className="row">
            <h2>{texts.newLobby}</h2>
            <button
              type="button"
              aria-label={lobby.close}
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          <GameImage
            key={selected.slug}
            name={selected.name}
            slug={selected.slug}
            hasImage={selected.hasImage}
          />
          <label>
            {texts.pickGame}
            <select
              value={selected.slug}
              onChange={(event) => select(event.target.value)}
            >
              {games.map((game) => (
                <option key={game.slug} value={game.slug}>
                  {game.name}
                </option>
              ))}
            </select>
          </label>
          <p>{texts.players(selected.minPlayers, selected.maxPlayers)}</p>
          <div className="row">
            <button
              type="button"
              aria-pressed={!privateLobby}
              onClick={() => setPrivate(false)}
            >
              {texts.openLobby}
            </button>
            <button
              type="button"
              aria-pressed={privateLobby}
              onClick={() => setPrivate(true)}
            >
              {texts.isPrivate}
            </button>
          </div>
          <p>{texts.invites}</p>
          <button
            type="button"
            className="primary arcade-action"
            disabled={disabled}
            onClick={() => {
              setOpen(false);
              startLobby(selected.slug, privateLobby);
            }}
          >
            {lobby.create}
          </button>
        </dialog>
      )}
    </>
  );
}
