import type { Look } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { shopTexts } from "./texts";

/** Named after the item, for example `/robots/in-love.svg`. */
export function createPictureUrl(picture: Look["picture"]): string {
  const name = picture?.replace("PICTURE_", "") ?? "CLASSIC";
  return `/robots/${name.toLowerCase().replace("_", "-")}.svg`;
}

export function getBackgroundUrl(background: Look["background"]) {
  if (!background) return undefined;
  const name = background
    .replace("BACKGROUND_", "")
    .toLowerCase()
    .replaceAll("_", "-");
  return "url(/backgrounds/" + name + ".svg)";
}

/** The name always stands next to it, so there is nothing to read out. */
export function PlayerPicture({ look }: { look: Look | undefined }) {
  return (
    <span className="player-picture" data-frame={look?.frame}>
      <img
        style={{
          backgroundImage: getBackgroundUrl(look?.background),
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        src={createPictureUrl(look?.picture)}
        alt=""
      />
    </span>
  );
}

export function PlayerName({
  name,
  look,
}: {
  name: string;
  look: Look | undefined;
}) {
  return (
    <span className="player-name" data-color={look?.nameColor}>
      {name}
    </span>
  );
}

export function PlayerTitle({ look }: { look: Look | undefined }) {
  const texts = useTexts(shopTexts);
  if (!look?.title) return null;
  return <span className="player-title">{texts.items[look.title]}</span>;
}
