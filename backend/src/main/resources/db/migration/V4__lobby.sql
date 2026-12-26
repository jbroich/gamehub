create schema lobby;

create table lobby.lobby (
    id uuid primary key,
    -- ID in the module registry.
    game_id uuid not null,
    -- ID in the module user, or null once the lobby is closed.
    host_user_id uuid,
    invite_code varchar(8) not null unique,
    -- Always private until there are public lobbies.
    visibility varchar(20) not null default 'PRIVATE' check (visibility in ('PRIVATE', 'PUBLIC')),
    status varchar(20) not null check (status in ('OPEN', 'IN_GAME', 'CLOSED')),
    revision bigint not null,
    created_at timestamptz not null,
    last_activity_at timestamptz not null,
    -- A closed lobby points to nobody, every other one has a host.
    constraint lobby_host check ((status = 'CLOSED') = (host_user_id is null))
);

create index lobby_open_last_activity on lobby.lobby (last_activity_at) where status = 'OPEN';

create table lobby.lobby_member (
    -- As the primary key, it makes sure that a player is in one lobby at most.
    user_id uuid primary key,
    lobby_id uuid not null references lobby.lobby (id),
    ready boolean not null,
    joined_at timestamptz not null
);

create index lobby_member_lobby on lobby.lobby_member (lobby_id);

-- Players whom the host removed. They cannot come back, not even with the invite code.
create table lobby.removed_player (
    lobby_id uuid not null references lobby.lobby (id),
    user_id uuid not null,
    primary key (lobby_id, user_id)
);

create index removed_player_user on lobby.removed_player (user_id);
