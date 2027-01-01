import { BrowserRouter, Route, Routes } from "react-router";

import { AchievementsPage } from "./features/achievements/AchievementsPage";
import { AdminPage } from "./features/admin/AdminPage";
import { ArcadePage } from "./features/arcade/ArcadePage";
import { CatalogPage } from "./features/catalog/CatalogPage";
import { GamePage } from "./features/catalog/GamePage";
import { NewLobbyPage } from "./features/catalog/NewLobbyPage";
import { PasswordPage } from "./features/accounts/PasswordPage";
import { DeveloperGamePage } from "./features/developer/DeveloperGamePage";
import { DeveloperPage } from "./features/developer/DeveloperPage";
import { FriendsPage } from "./features/friends/FriendsPage";
import { PlayerNewsProvider } from "./features/friends/PlayerNewsProvider";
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
import { LoginGate } from "./login/LoginGate";
import { LoginProvider } from "./login/LoginProvider";
import { NotFoundPage } from "./NotFoundPage";

const openPage = (address: string) => window.location.assign(address);
const openPageInstead = (address: string) => window.location.replace(address);

export function App({
  leaveTo = openPage,
  replacePage = openPageInstead,
}: {
  /** Opens a page outside of the hub. */
  leaveTo?: (address: string) => void;
  /** Like `leaveTo`, but the way back does not lead to the hub. */
  replacePage?: (address: string) => void;
}) {
  return (
    <LanguageProvider>
      <LoginProvider>
        <OwnLookProvider>
          <PlayerNewsProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<Layout />}>
                  {/* For people who cannot log in yet. */}
                  <Route path="invitation" element={<InvitationPage />} />
                  <Route path="password" element={<PasswordPage />} />
                </Route>
                <Route element={<LoginGate replacePage={replacePage} />}>
                  <Route element={<Layout />}>
                    <Route index element={<CatalogPage />} />
                    <Route path="arcade" element={<ArcadePage />} />
                    <Route path="games/:slug" element={<GamePage />} />
                    <Route path="join/:inviteCode" element={<JoinPage />} />
                    <Route path="calls/:lobbyId" element={<CallPage />} />
                    <Route path="lobby/new" element={<NewLobbyPage />} />
                    <Route
                      path="lobby"
                      element={<LobbyPage leaveTo={leaveTo} />}
                    />
                    <Route path="friends" element={<FriendsPage />} />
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
                    <Route
                      path="profile"
                      element={<ProfilePage leaveTo={leaveTo} />}
                    />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </PlayerNewsProvider>
        </OwnLookProvider>
      </LoginProvider>
    </LanguageProvider>
  );
}
