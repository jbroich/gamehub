import { useState } from "react";

import { changeImage, HubError, type GameDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { GameImage } from "../../ui/GameImage";
import { ErrorMessage } from "../../ui/states";
import { commonTexts } from "../../ui/texts";
import { FileButton } from "./FileButton";
import { getGameName } from "./GameState";
import { developerTexts } from "./texts";

const maxImageBytes = 1024 * 1024;
const imageTypes = ["image/png", "image/jpeg", "image/webp"];

export function ImageForm({
  game,
  reload,
}: {
  game: GameDetails;
  reload: () => Promise<void>;
}) {
  const texts = useTexts(developerTexts);
  const common = useTexts(commonTexts);
  const { isRunning, error, run } = useAction();
  const [changeCount, setChangeCount] = useState(0);
  const [isSaved, setIsSaved] = useState(false);

  async function upload(image: File) {
    setIsSaved(false);
    const hasWorked = await run(async (csrf) => {
      // The hub would refuse it as well, but only after the whole upload.
      if (image.size > maxImageBytes || !imageTypes.includes(image.type)) {
        throw new HubError("IMAGE_INVALID");
      }
      await changeImage(csrf, game.slug, image);
      await reload();
    });
    if (!hasWorked) return;
    setChangeCount((current) => current + 1);
    setIsSaved(true);
  }

  return (
    <section className="panel">
      <h2>{texts.image}</h2>
      <GameImage
        slug={game.slug}
        name={getGameName(game)}
        hasImage={game.hasImage}
        version={changeCount}
      />
      <p id="image-hint" className="muted">
        {texts.imageHint}
      </p>
      {error && <ErrorMessage id="image-error" error={error} />}
      <FileButton
        id="image"
        label={texts.chooseImage}
        accept={imageTypes.join(",")}
        isDisabled={isRunning}
        describedBy={error ? "image-hint image-error" : "image-hint"}
        isInvalid={error !== undefined}
        onChoose={(image) => void upload(image)}
      />
      {isRunning && <p role="status">{common.loading}</p>}
      {isSaved && <p role="status">{common.saved}</p>}
    </section>
  );
}
