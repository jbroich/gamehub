# GameHub

Platform on which groups of players meet and play independently developed browser games together.

## Language

**Username**:
Name with which a person logs in. It is unique, never changes, and nobody else needs to know it.
_Avoid_: Login, account name

**Display Name**:
Name under which other players see a person. It can be changed and does not have to be unique.
_Avoid_: Nickname, username

**Invitation**:
Proof with which a person without an account creates one, once. An admin passes it on as a link.
_Avoid_: Registration, invite code (that leads into a **Lobby**)

**Game**:
What a developer offers in the catalog under a permanent slug. It consists of **Game Versions**.
_Avoid_: App, title

**Game Version**:
One submitted manifest together with the exact image it stood for. Only an admin can approve it.
_Avoid_: Release, build

**Active Version**:
The **Game Version** that new **Sessions** use: the one approved last that has not been withdrawn.
_Avoid_: Current version, latest version

**Withdraw**:
To take back an approved **Game Version** for good. Developers and admins can do it.
_Avoid_: Delete, roll back, disable (that hides the whole **Game**)

**Lobby**:
Group of players who meet before a game and return to after it. A player is in at most one.
_Avoid_: Room, party

**Member**:
Player who is in a **Lobby** right now. Whoever joins while a **Session** is running is a member, but not a **Participant**.
_Avoid_: Participant (that is the **Session**), user

**Invite Code**:
Eight characters that lead into a **Lobby** as long as it exists.
_Avoid_: Password, link, **Invitation** (that leads to an account), one-time code (that leads into an **Instance**)

**Public Lobby**:
**Lobby** that everybody with an account finds and can join. A private one only opens with its **Invite Code**.
_Avoid_: Open lobby (outside of the interface, because a lobby is also open between two games)

**Call**:
What a **Member** sends to a player who is online, so that they join the **Lobby** with one click. It ends after a few minutes. The interface says invitation.
_Avoid_: Invitation (that leads to an account), notification

**Arcade**:
Virtual hall in 3D where players walk around with their robots, meet and choose a **Game**. There is only one, for everybody who is online.
_Avoid_: Virtual lobby, room (a **Lobby** is the group before a game)

**Portal**:
Place in the **Arcade** that leads into a **Lobby** that anybody can join, as long as it is open.

**Gesture**:
What a **Visitor** does for the others to see: jump, wave, dance or laugh.

**Visitor**:
Player who has the **Arcade** open right now. Whoever is online without that is elsewhere.
_Avoid_: **Member** (that is the **Lobby**), guest

**Ready**:
What a **Member** sets to confirm that the next **Session** can start. The **Host** always counts as ready.
_Avoid_: Active, online

**Remove**:
What a **Host** does to a **Member** who must not come back to this **Lobby**.
_Avoid_: Kick, ban (that sounds like the whole platform)

**Session**:
One play-through of a game by the members of a **Lobby**, from start to **Result**.
_Avoid_: Match, round (a session can have several)

**Round**:
One play-through within a **Session** after which the game goes on. Only some games have them. For the statistics, it counts like a **Session**.
_Avoid_: Match, game

**Instance**:
The running copy of a game that exists for exactly one **Session**.
_Avoid_: Server, game session

**Participant**:
Player who was in the **Lobby** when the **Session** started, whether or not they open the game.
_Avoid_: Member (that is the **Lobby**)

**Host**:
**Member** who decides about the **Lobby**: which **Game** is played, when it starts and who has to go. In a **Session**, it is the **Participant** who started it, even if the role in the lobby changes later. Games may let them choose the settings.
_Avoid_: Owner, admin

**Instance Token**:
Proof with which an **Instance** calls the Game API, always for its own **Session**.
_Avoid_: One-time code (that belongs to a **Participant**), API key

**One-Time Code**:
Proof with which a **Participant** enters an **Instance** once. Called `ticket` in the Game API.
_Avoid_: Token, invite code (that leads into a **Lobby**)

**Result**:
What a game reports at the end of a **Session**: either completed with a **Placement** for each **Participant**, or aborted with a reason.
_Avoid_: Score

**Cancel**:
What the current **Host** of a **Lobby** or an admin does to end a **Session** early. It then has no **Result**.
_Avoid_: Abort (that is what the game or the hub does if something goes wrong), stop

**Placement**:
Rank of a **Participant** in the **Result**, decided by the rules of the game. It alone says who won.
_Avoid_: Position

**Score**:
Optional number shown next to the **Placement**. It has no influence on who won.
_Avoid_: Points

**Mock Hub**:
Stand-in for the GameHub with which developers build and test a game on their own.
_Avoid_: Simulator, test hub

**Check**:
One **Session** in which the **Mock Hub** starts the finished game itself and reports every violation of the Game Contract. It helps developers and does not replace the approval by an admin.
_Avoid_: Validation, certification
