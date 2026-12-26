import type { GameDetails } from "../api/hub";
import { defineTexts, useTexts } from "../i18n/language";
import { Confirmation } from "./Confirmation";

const withdrawalTexts = defineTexts(
  {
    permanent: (version: string) =>
      `Version ${version} wird endgültig zurückgezogen und kann nicht noch einmal freigegeben werden.`,
    activeWithPredecessor:
      "Neue Sitzungen nutzen dann die Version, die davor freigegeben wurde. Gibt es deren Image nicht mehr, verschwindet das Spiel aus dem Katalog.",
    activeAndOnly:
      "Es ist die einzige freigegebene Version, das Spiel verschwindet also aus dem Katalog.",
    notActive: "Die aktive Version bleibt, wie sie ist.",
    withdraw: "Endgültig zurückziehen",
  },
  {
    permanent: (version: string) =>
      `Version ${version} is withdrawn for good and cannot be approved again.`,
    activeWithPredecessor:
      "New sessions then use the version that was approved before. If its image no longer exists, the game leaves the catalog.",
    activeAndOnly:
      "It is the only approved version, so the game leaves the catalog.",
    notActive: "The active version stays as it is.",
    withdraw: "Withdraw for good",
  },
);

/** Explains to developers and admins what happens without the version. */
export function WithdrawalConfirmation({
  game,
  version,
  isRunning,
  onConfirm,
  onCancel,
}: {
  game: GameDetails;
  version: string;
  isRunning: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const texts = useTexts(withdrawalTexts);
  const hasOtherApprovedVersion = game.versions.some(
    (other) => other.status === "APPROVED" && other.version !== version,
  );

  function describeConsequence(): string {
    if (version !== game.activeVersion) return texts.notActive;
    return hasOtherApprovedVersion
      ? texts.activeWithPredecessor
      : texts.activeAndOnly;
  }

  return (
    <Confirmation
      confirmLabel={texts.withdraw}
      isRunning={isRunning}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {texts.permanent(version)} {describeConsequence()}
    </Confirmation>
  );
}
