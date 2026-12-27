import { defineTexts, useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { Accounts } from "../accounts/Accounts";
import { Invitations } from "../invitations/Invitations";

const peopleTexts = defineTexts({ title: "Leute" }, { title: "People" });

/** Who is here, and who may join. */
export function PeoplePage() {
  const texts = useTexts(peopleTexts);
  return (
    <>
      <h1>{texts.title}</h1>
      <RequireLogin role="ADMIN">
        {() => (
          <>
            <Invitations />
            <Accounts />
          </>
        )}
      </RequireLogin>
    </>
  );
}
