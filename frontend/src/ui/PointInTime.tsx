import { useLanguage } from "../i18n/language";

/** The hub sends UTC, players see the time where they are. */
export function PointInTime({ instant }: { instant: string }) {
  const { language } = useLanguage();
  const format = new Intl.DateTimeFormat(language.toLowerCase(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return <time dateTime={instant}>{format.format(new Date(instant))}</time>;
}
