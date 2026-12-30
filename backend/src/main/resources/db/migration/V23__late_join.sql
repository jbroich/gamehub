-- From the manifest: whether players can still join while a session is active.
alter table registry.game_version
    add column late_join boolean not null default false;

-- Whether they joined after the start. The game may not know them yet when it submits its result.
alter table session.session_participant
    add column joined_late boolean not null default false;
