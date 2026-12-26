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
  // The name is always next to it, so the image itself says nothing new.
  if (hasImage) {
    return (
      <img
        className="game-image"
        src={`${createImageUrl(slug)}?version=${version}`}
        alt=""
      />
    );
  }
  return (
    <div className="game-image placeholder" aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </div>
  );
}
