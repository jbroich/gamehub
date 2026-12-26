import type { HubError } from "../api/hub";
import { defineTexts, useTexts } from "../i18n/language";
import { ErrorMessage } from "./states";

const lengthTexts = defineTexts(
  {
    left: (count: number) => `Noch ${count} Zeichen`,
    tooMany: (count: number) => `${count} Zeichen zu viel`,
  },
  {
    left: (count: number) =>
      count === 1 ? "1 character left" : `${count} characters left`,
    tooMany: (count: number) =>
      count === 1 ? "1 character too many" : `${count} characters too many`,
  },
);

/** The hub has the same limit for descriptions and for reasons. */
const maxLength = 500;

/**
 * Several lines of text. Shows how much still fits instead of silently cutting
 * off the end of a pasted text.
 */
export function LimitedTextArea({
  id,
  label,
  text,
  error,
  isRequired = false,
  hasFocus = false,
  onChange,
}: {
  id: string;
  label: string;
  text: string;
  /** What the hub did not like about this text. */
  error?: HubError | undefined;
  isRequired?: boolean;
  /** Whether it takes the focus as soon as it appears. */
  hasFocus?: boolean;
  onChange: (newText: string) => void;
}) {
  const texts = useTexts(lengthTexts);
  // Counts like the hub: an emoji is one character.
  const charactersLeft = maxLength - [...text].length;
  const isTooLong = charactersLeft < 0;
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={5}
        value={text}
        required={isRequired}
        autoFocus={hasFocus}
        aria-invalid={isTooLong || error !== undefined}
        aria-describedby={error ? `${id}-length ${id}-error` : `${id}-length`}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`${id}-length`} className={isTooLong ? "error" : "muted"}>
        {isTooLong
          ? texts.tooMany(-charactersLeft)
          : texts.left(charactersLeft)}
      </p>
      {error && <ErrorMessage id={`${id}-error`} error={error} />}
    </>
  );
}
