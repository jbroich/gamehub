import { Link } from "react-router";

import { useTexts } from "../../i18n/language";
import { RequireLogin } from "../../login/RequireLogin";
import { Icon } from "../../ui/Icon";
import { LobbyCreation } from "../lobby/LobbyCreation";
import { catalogTexts } from "./texts";

/** Also for players who are in a lobby and want another one. */
export function NewLobbyPage() {
  const texts = useTexts(catalogTexts);
  return (
    <>
      <Link className="back-link" to="/">
        <Icon name="back" />
        {texts.allGames}
      </Link>
      <h1>{texts.newLobby}</h1>
      <RequireLogin>{() => <LobbyCreation />}</RequireLogin>
    </>
  );
}
