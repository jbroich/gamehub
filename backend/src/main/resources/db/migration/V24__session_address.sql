-- The part of the public address that belongs to the session. Sessions of the same game take turns with it.
alter table session.game_session
    add column address_name varchar(63);

-- Instances that are running right now stay where they are.
update session.game_session set address_name = replace(cast(id as text), '-', '');

alter table session.game_session
    alter column address_name set not null;

-- Two instances never share an address, not even while the older one is waiting for its cleanup.
create unique index game_session_address on session.game_session (address_name) where resources_released_at is null;
