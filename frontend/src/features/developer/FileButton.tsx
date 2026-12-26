/**
 * Looks like the other buttons. The one of the browser would also show its own
 * texts, in the language of the browser instead of the chosen one.
 */
export function FileButton({
  id,
  label,
  accept,
  isDisabled,
  describedBy,
  isInvalid = false,
  onChoose,
}: {
  id: string;
  label: string;
  /** The types of files the browser offers. */
  accept: string;
  isDisabled: boolean;
  describedBy: string;
  isInvalid?: boolean;
  onChoose: (file: File) => void;
}) {
  return (
    <div className="file-button">
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={isDisabled}
        aria-describedby={describedBy}
        aria-invalid={isInvalid}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onChoose(file);
          // Otherwise choosing the same file again would do nothing.
          event.target.value = "";
        }}
      />
      <label className="button" htmlFor={id}>
        {label}
      </label>
    </div>
  );
}
