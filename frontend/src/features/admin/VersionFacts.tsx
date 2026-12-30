import type { ReviewedVersion } from "../../api/hub";
import { useLanguage, useTexts } from "../../i18n/language";
import { PointInTime } from "../../ui/PointInTime";
import { adminTexts } from "./texts";

/** Everything an admin needs to know before new sessions use the version. */
export function VersionFacts({
  reviewedVersion: { slug, developerName, version },
}: {
  reviewedVersion: ReviewedVersion;
}) {
  const texts = useTexts(adminTexts);
  const { language } = useLanguage();
  const numberFormat = new Intl.NumberFormat(language.toLowerCase());
  const facts = [
    { term: texts.slug, content: slug },
    { term: texts.developer, content: developerName ?? texts.noDeveloper },
    {
      term: texts.submittedAt,
      content: <PointInTime instant={version.submittedAt} />,
    },
    {
      term: texts.players,
      content:
        version.minPlayers === version.maxPlayers
          ? version.minPlayers
          : `${version.minPlayers}–${version.maxPlayers}`,
    },
    {
      term: texts.cpu,
      content: texts.cores(numberFormat.format(version.cpuMillis / 1000)),
    },
    { term: texts.memory, content: `${version.memoryMib} MiB` },
    {
      term: texts.maxDuration,
      content: texts.minutes(version.maxDurationMinutes),
    },
    { term: texts.lateJoin, content: texts.yesOrNo(version.lateJoin) },
    { term: texts.port, content: version.port },
    {
      term: texts.healthEndpoint,
      content: <code>{version.healthEndpoint}</code>,
    },
    { term: texts.image, content: <code>{version.imageReference}</code> },
    ...(version.hasPrivateImage
      ? [{ term: texts.privateImage, content: texts.privateImageHint }]
      : []),
    { term: texts.digest, content: <code>{version.imageDigest}</code> },
    ...version.achievements.map(({ id, name, description }, index) => ({
      term: texts.achievement(index + 1),
      content: (
        <>
          {name} (<code>{id}</code>): {description}
        </>
      ),
    })),
  ];
  return (
    <dl className="version-facts">
      {facts.map(({ term, content }) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{content}</dd>
        </div>
      ))}
    </dl>
  );
}
