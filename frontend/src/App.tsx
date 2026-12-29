import { BrowserRouter, Route, Routes } from "react-router";

import { AchievementsPage } from "./features/achievements/AchievementsPage";
import { AdminPage } from "./features/admin/AdminPage";
import { CatalogPage } from "./features/catalog/CatalogPage";
import { GamePage } from "./features/catalog/GamePage";
import { NewLobbyPage } from "./features/catalog/NewLobbyPage";
import { PasswordPage } from "./features/accounts/PasswordPage";
import { DeveloperGamePage } from "./features/developer/DeveloperGamePage";
import { DeveloperPage } from "./features/developer/DeveloperPage";
import { InvitationPage } from "./features/invitations/InvitationPage";
import { CallPage, JoinPage } from "./features/lobby/JoinPage";
import { LeaderboardPage } from "./features/leaderboard/LeaderboardPage";
import { LobbyPage } from "./features/lobby/LobbyPage";
import { PeoplePage } from "./features/people/PeoplePage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { OwnLookProvider } from "./features/shop/OwnLookProvider";
import { ShopPage } from "./features/shop/ShopPage";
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
        <OwnLookProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<CatalogPage />} />
                <Route path="games/:slug" element={<GamePage />} />
                <Route path="join/:inviteCode" element={<JoinPage />} />
                <Route path="calls/:lobbyId" element={<CallPage />} />
                <Route path="lobby/new" element={<NewLobbyPage />} />
                <Route path="lobby" element={<LobbyPage leaveTo={leaveTo} />} />
                <Route path="achievements" element={<AchievementsPage />} />
                <Route path="shop" element={<ShopPage />} />
                <Route path="leaderboard" element={<LeaderboardPage />} />
                <Route path="developer" element={<DeveloperPage />} />
                <Route
                  path="developer/games/:slug"
                  element={<DeveloperGamePage />}
                />
                <Route path="admin" element={<AdminPage />} />
                <Route path="people" element={<PeoplePage />} />
                <Route path="invitation" element={<InvitationPage />} />
                <Route path="password" element={<PasswordPage />} />
                <Route
                  path="profile"
                  element={<ProfilePage leaveTo={leaveTo} />}
                />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </OwnLookProvider>
      </LoginProvider>
    </LanguageProvider>
  );
}
