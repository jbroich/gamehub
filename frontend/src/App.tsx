import { BrowserRouter, Route, Routes } from "react-router";

import { AdminPage } from "./features/admin/AdminPage";
import { CatalogPage } from "./features/catalog/CatalogPage";
import { GamePage } from "./features/catalog/GamePage";
import { DeveloperGamePage } from "./features/developer/DeveloperGamePage";
import { DeveloperPage } from "./features/developer/DeveloperPage";
import { InvitationPage } from "./features/invitations/InvitationPage";
import { InvitationsPage } from "./features/invitations/InvitationsPage";
import { JoinPage } from "./features/lobby/JoinPage";
import { LobbyPage } from "./features/lobby/LobbyPage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { LanguageProvider } from "./i18n/language";
import { Layout } from "./Layout";
import { LoginProvider } from "./login/LoginProvider";
import { NotFoundPage } from "./NotFoundPage";

export function App({
  leaveTo = (address) => window.location.assign(address),
}: {
  /** Opens a page outside of the hub. */
  leaveTo?: (address: string) => void;
}) {
  return (
    <LanguageProvider>
      <LoginProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<CatalogPage />} />
              <Route path="games/:slug" element={<GamePage />} />
              <Route path="join/:inviteCode" element={<JoinPage />} />
              <Route path="lobby" element={<LobbyPage leaveTo={leaveTo} />} />
              <Route path="developer" element={<DeveloperPage />} />
              <Route
                path="developer/games/:slug"
                element={<DeveloperGamePage />}
              />
              <Route path="admin" element={<AdminPage />} />
              <Route path="invitations" element={<InvitationsPage />} />
              <Route path="invitation" element={<InvitationPage />} />
              <Route
                path="profile"
                element={<ProfilePage leaveTo={leaveTo} />}
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </LoginProvider>
    </LanguageProvider>
  );
}
