# GameHub

Platform on which groups of players meet and play independently developed browser games together.

## Language

**Username**:
Name with which a person logs in. It is unique, never changes, and nobody else needs to know it.
_Avoid_: Login, account name

**Display Name**:
Name under which other players see a person. It can be changed and does not have to be unique.
_Avoid_: Nickname, username

**Lobby**:
Group of players who meet before a game and return to after it.
_Avoid_: Room, party

**Session**:
One play-through of a game by the members of a **Lobby**, from start to **Result**.
_Avoid_: Match, round

**Instance**:
The running copy of a game that exists for exactly one **Session**.
_Avoid_: Server, game session

**Participant**:
Player who was in the **Lobby** when the **Session** started, whether or not they open the game.
_Avoid_: Member (that is the **Lobby**)

**Host**:
**Participant** who started the **Session**. Games may let them choose the settings.
_Avoid_: Owner, admin

**One-Time Code**:
Proof with which a **Participant** enters an **Instance** once. Called `ticket` in the Game API.
_Avoid_: Token, invite code (that leads into a **Lobby**)

**Result**:
What a game reports at the end of a **Session**: either completed with a **Placement** for each **Participant**, or aborted with a reason.
_Avoid_: Score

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
