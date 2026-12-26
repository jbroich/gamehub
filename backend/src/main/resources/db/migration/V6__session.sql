create schema session;

create table session.game_session (
    id uuid primary key,
    -- ID in the module lobby.
    lobby_id uuid not null,
    -- IDs in the module registry.
    game_id uuid not null,
    game_version_id uuid not null,
    status varchar(20) not null check (status in ('STARTING', 'RUNNING', 'COMPLETED', 'FAILED', 'ABORTED')),
    end_reason varchar(30) check (end_reason in (
        'CAPACITY_EXHAUSTED', 'IMAGE_UNAVAILABLE', 'START_TIMEOUT', 'INSTANCE_CRASHED', 'HEARTBEAT_LOST',
        'MAX_DURATION_REACHED', 'NOBODY_JOINED', 'CANCELLED_BY_HOST', 'CANCELLED_BY_ADMIN', 'ABORTED_BY_GAME')),
    -- What the game tells the players if it ended the session without a result.
    abort_reason varchar(200),
    created_at timestamptz not null,
    -- When the instance was ready.
    started_at timestamptz,
    last_heartbeat_at timestamptz,
    deadline_at timestamptz not null,
    ended_at timestamptz,
    resources_released_at timestamptz,
    constraint game_session_started check (case status
        when 'STARTING' then started_at is null
        when 'FAILED' then started_at is null
        when 'ABORTED' then true
        else started_at is not null end),
    constraint game_session_ended check ((status in ('COMPLETED', 'FAILED', 'ABORTED')) = (ended_at is not null)),
    constraint game_session_end_reason check ((status in ('FAILED', 'ABORTED')) = (end_reason is not null)),
    constraint game_session_abort_reason check (
        (end_reason is not distinct from 'ABORTED_BY_GAME') = (abort_reason is not null)),
    constraint game_session_released check (resources_released_at is null or ended_at is not null)
);

-- However many requests start a game at the same time, a lobby has one active session at most.
create unique index game_session_active on session.game_session (lobby_id) where status in ('STARTING', 'RUNNING');

create index game_session_lobby on session.game_session (lobby_id, created_at);

create table session.session_participant (
    session_id uuid not null references session.game_session (id),
    -- The only ID the game knows. It is random and new for every session.
    player_id varchar(64) not null,
    -- ID in the module user. Null, like the name, once the player deleted their account.
    user_id uuid,
    display_name varchar(80),
    host boolean not null,
    -- The host removed them from the lobby, so they get no new one-time code.
    access_revoked boolean not null,
    -- When they entered the game for the first time.
    joined_at timestamptz,
    -- The result, null unless the session is completed.
    placement int check (placement >= 1),
    score bigint,
    finished boolean,
    primary key (session_id, player_id),
    unique (session_id, user_id),
    constraint session_participant_anonymous check ((user_id is null) = (display_name is null)),
    constraint session_participant_result check (
        (placement is null) = (finished is null) and (score is null or placement is not null))
);

create index session_participant_user on session.session_participant (user_id);
create unique index session_participant_host on session.session_participant (session_id) where host;

-- One-time codes. They refer to the participant and not to the user, so nothing about a person is in here.
create table session.join_ticket (
    -- SHA-256 as hexadecimal text. The code itself is never stored.
    token_hash varchar(64) primary key,
    session_id uuid not null,
    player_id varchar(64) not null,
    expires_at timestamptz not null,
    used_at timestamptz,
    foreign key (session_id, player_id) references session.session_participant (session_id, player_id)
);

create index join_ticket_participant on session.join_ticket (session_id, player_id);
