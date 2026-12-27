import {
  findActiveSessions,
  findAllGames,
  findSubmittedVersions,
} from "../../api/hub";
import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { LoadedContent } from "../../ui/states";
import { useLoading } from "../../ui/useLoading";
import { ActiveSessions } from "./ActiveSessions";
import { AllGames } from "./AllGames";
import { SubmittedVersions } from "./SubmittedVersions";
import { adminTexts } from "./texts";

export function AdminPage() {
  const texts = useTexts(adminTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin role="ADMIN">{() => <AdminLists />}</RequireLogin>
    </>
  );
}

function AdminLists() {
  const texts = useTexts(adminTexts);
  const submittedVersions = useLoading(findSubmittedVersions);
  const allGames = useLoading(findAllGames);
  const activeSessions = useLoading(findActiveSessions);

  /** An approval changes both lists. */
  async function reloadBoth() {
    await Promise.all([submittedVersions.reload(), allGames.reload()]);
  }

  return (
    <>
      <section className="admin-section">
        <h2>{texts.submittedTitle}</h2>
        <LoadedContent {...submittedVersions}>
          {(versions) => (
            <SubmittedVersions
              reviewedVersions={versions}
              reload={reloadBoth}
            />
          )}
        </LoadedContent>
      </section>
      <section className="admin-section">
        <h2>{texts.sessionsTitle}</h2>
        <LoadedContent {...activeSessions}>
          {(sessions) => (
            <ActiveSessions
              sessions={sessions}
              reload={activeSessions.reload}
            />
          )}
        </LoadedContent>
      </section>
      <section className="admin-section">
        <h2>{texts.gamesTitle}</h2>
        <LoadedContent {...allGames}>
          {(games) => <AllGames games={games} reload={reloadBoth} />}
        </LoadedContent>
      </section>
    </>
  );
}
