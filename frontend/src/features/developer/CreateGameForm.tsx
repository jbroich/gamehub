import { useState } from "react";
import { useNavigate } from "react-router";

import { createGame } from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { useAction } from "../../login/useAction";
import { LimitedTextArea } from "../../ui/LimitedTextArea";
import { ErrorMessage } from "../../ui/states";
import { developerTexts } from "./texts";

export function CreateGameForm({ displayName }: { displayName: string }) {
  const texts = useTexts(developerTexts);
  const navigate = useNavigate();
  const { isRunning, error, run, clearError } = useAction();
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");

  const isDescriptionWrong = error?.code === "DESCRIPTION_INVALID";
  const isSlugWrong =
    error !== undefined && ["SLUG_INVALID", "SLUG_TAKEN"].includes(error.code);

  async function create() {
    if (await run((csrf) => createGame(csrf, { slug, description }))) {
      await navigate(`/developer/games/${slug}`);
    }
  }

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <h2>{texts.createTitle}</h2>
      <label htmlFor="slug">{texts.slug}</label>
      <input
        id="slug"
        // Phones would start with a capital letter, which is not allowed.
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        value={slug}
        aria-invalid={isSlugWrong}
        aria-describedby={isSlugWrong ? "slug-hint slug-error" : "slug-hint"}
        onChange={(event) => {
          setSlug(event.target.value);
          clearError();
        }}
      />
      <p id="slug-hint" className="muted">
        {texts.slugHint}
      </p>
      {isSlugWrong && <ErrorMessage id="slug-error" error={error} />}
      <LimitedTextArea
        id="description"
        label={texts.description}
        text={description}
        error={isDescriptionWrong ? error : undefined}
        onChange={(newDescription) => {
          setDescription(newDescription);
          clearError();
        }}
      />
      <p>{texts.nameBecomesPublic(displayName)}</p>
      {error && !isSlugWrong && !isDescriptionWrong && (
        <ErrorMessage error={error} />
      )}
      <button type="submit" disabled={isRunning}>
        {texts.create}
      </button>
    </form>
  );
}
