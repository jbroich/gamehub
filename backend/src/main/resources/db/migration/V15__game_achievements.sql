-- What players can achieve in a game, from the manifest. Versions from before have none.
create table registry.version_achievement (
    version_id uuid not null references registry.game_version (id),
    -- In the order of the manifest.
    position int not null,
    achievement_id varchar(40) not null,
    name varchar(40) not null,
    description varchar(120) not null,
    primary key (version_id, position),
    unique (version_id, achievement_id)
);

-- What the game reported together with the result, also IDs that are not in its manifest. Null if there was nothing.
alter table session.session_participant add column achievements varchar(40)[];
alter table session.session_participant add constraint session_participant_achievements
    check (achievements is null or placement is not null);
