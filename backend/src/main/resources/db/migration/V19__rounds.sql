-- A round that the players finished while the session went on. For the statistics, it counts like a whole session.
create table session.session_round (
    id uuid primary key,
    session_id uuid not null references session.game_session (id),
    -- Given by the game, starting with 1.
    number int not null check (number between 1 and 1000),
    ended_at timestamptz not null,
    -- The game may send the same round several times.
    unique (session_id, number)
);

create index session_round_ended on session.session_round (ended_at);

-- Whoever played it. The names are only in session_participant, so deleting an account changes nothing here.
create table session.round_result (
    round_id uuid not null references session.session_round (id),
    player_id varchar(64) not null,
    placement int not null check (placement >= 1),
    score bigint,
    finished boolean not null,
    achievements varchar(40)[],
    primary key (round_id, player_id)
);
