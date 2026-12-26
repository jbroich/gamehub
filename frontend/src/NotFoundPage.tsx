import { Link } from "react-router";

import { defineTexts, useTexts } from "./i18n/language";

const notFoundTexts = defineTexts(
  { title: "Diese Seite gibt es nicht", back: "Zu den Spielen" },
  { title: "This page does not exist", back: "To the games" },
);

export function NotFoundPage() {
  const texts = useTexts(notFoundTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <Link to="/">{texts.back}</Link>
    </>
  );
}
