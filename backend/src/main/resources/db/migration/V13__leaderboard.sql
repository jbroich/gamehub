create schema statistics;

-- Who does not want to be in the leaderboards. Everybody else is.
create table statistics.hidden_player (
    -- ID in the module user.
    user_id uuid primary key
);

-- The leaderboards read all sessions of a period.
create index game_session_ended on session.game_session (ended_at) where status = 'COMPLETED';
