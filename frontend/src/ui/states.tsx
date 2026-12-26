import type { ReactNode } from "react";

import type { HubError } from "../api/hub";
import { useTexts } from "../i18n/language";
import { commonTexts, errorTexts } from "./texts";
import type { Loading } from "./useLoading";

/** Explains an error in the language of the player. */
export function ErrorMessage({ error, id }: { error: HubError; id?: string }) {
  const texts = useTexts(errorTexts);
  return (
    <div id={id} className="error" role="alert">
      <p>{texts[error.code] ?? texts["UNKNOWN"]}</p>
      {error.invalidFields.length > 0 && (
        <ul>
          {error.invalidFields.map(({ field, message }) => (
            // Stays in English, like the names of the fields.
            <li key={`${field} ${message}`} lang="en">
              <code>{field}</code>: {message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LoadingMessage() {
  return (
    <p className="muted" role="status">
      {useTexts(commonTexts).loading}
    </p>
  );
}

/** Shows what was loaded, or why there is nothing to show yet. */
export function LoadedContent<Content>({
  loading,
  reload,
  children,
}: {
  loading: Loading<Content>;
  reload: () => Promise<void>;
  children: (content: Content) => ReactNode;
}) {
  const texts = useTexts(commonTexts);
  if (loading.state === "LOADING") return <LoadingMessage />;
  const error =
    loading.state === "FAILED" ? loading.error : loading.reloadError;
  return (
    <>
      {error && (
        <>
          <ErrorMessage error={error} />
          <button type="button" onClick={() => void reload()}>
            {texts.tryAgain}
          </button>
        </>
      )}
      {loading.state === "LOADED" && children(loading.content)}
    </>
  );
}

/** Says why a list is empty and what comes next. */
export function EmptyMessage({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
