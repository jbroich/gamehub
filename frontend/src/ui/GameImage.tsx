import { useState } from "react";
import { createImageUrl } from "../api/hub";

/** The preview image, or a colored area with the first letter of the name. */
export function GameImage({
  slug,
  name,
  hasImage,
  version = 0,
}: {
  slug: string;
  name: string;
  hasImage: boolean;
  /** Loads the image again if it changes. */
  version?: number;
}) {
  const [unavailable, setUnavailable] = useState<string>();
  const source = `${createImageUrl(slug)}?version=${version}`;
  // The name is always next to it, so the image itself says nothing new.
  if (hasImage && source !== unavailable) {
    return (
      <img
        className="game-image"
        // There may be hundreds of games in a list.
        loading="lazy"
        src={source}
        onError={() => setUnavailable(source)}
        alt=""
      />
    );
  }
  const palette =
    [...slug].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 3;
  return (
    <div
      className="game-image placeholder"
      data-palette={palette}
      aria-hidden="true"
    >
      <span>{[...name][0]?.toUpperCase()}</span>
    </div>
  );
}
