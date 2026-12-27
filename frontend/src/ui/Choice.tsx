import { useId, type Ref } from "react";

/** One of several options that exclude each other, with a line about what it means. */
export function Choice({
  name,
  label,
  description,
  isChosen,
  onChoose,
  inputRef,
}: {
  /** The same for all choices that belong together. */
  name: string;
  label: string;
  description: string;
  isChosen: boolean;
  onChoose: () => void;
  inputRef?: Ref<HTMLInputElement> | undefined;
}) {
  const descriptionId = useId();
  return (
    <label>
      <input
        ref={inputRef}
        type="radio"
        name={name}
        checked={isChosen}
        aria-describedby={descriptionId}
        onChange={onChoose}
      />
      <span>
        {label}
        <span id={descriptionId} className="muted">
          {description}
        </span>
      </span>
    </label>
  );
}
