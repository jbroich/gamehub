-- New lobbies are public, unless the host decides otherwise. Those from before stay private, because nobody told their
-- members that others would see them.
create index lobby_public on lobby.lobby (created_at) where visibility = 'PUBLIC' and status <> 'CLOSED';
