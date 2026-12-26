-- The reconciler asks for them every two seconds, and almost all sessions are over.
create index game_session_with_resources on session.game_session (created_at) where resources_released_at is null;
