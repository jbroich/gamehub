import { useState } from "react";

import { changeDescription, type GameDetails } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { LimitedTextArea } from "../../ui/LimitedTextArea";
import { commonTexts } from "../../ui/texts";
import { developerTexts } from "./texts";

export function DescriptionForm({
  game,
  reload,
}: {
  game: GameDetails;
  reload: () => Promise<void>;
}) {
  const texts = useTexts(developerTexts);
  const common = useTexts(commonTexts);
  const { isRunning, error, run, clearError } = useAction();
  const [description, setDescription] = useState(game.description);
  const [isSaved, setIsSaved] = useState(false);

  async function save() {
    const hasWorked = await run(async (csrf) => {
      await changeDescription(csrf, game.slug, description);
      await reload();
    });
    setIsSaved(hasWorked);
  }

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <LimitedTextArea
        id="description"
        label={texts.description}
        text={description}
        error={error}
        onChange={(newDescription) => {
          setDescription(newDescription);
          setIsSaved(false);
          clearError();
        }}
      />
      <p className="muted">{texts.descriptionHint}</p>
      <button type="submit" disabled={isRunning}>
        {common.save}
      </button>
      {isSaved && <p role="status">{common.saved}</p>}
    </form>
  );
}
