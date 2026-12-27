alter table registry.game
    add column automatic_updates boolean not null default false,
    -- Why the latest image could not be used, or null if there is nothing wrong with it.
    add column update_problem varchar(20) check (update_problem in ('IMAGE_MISSING', 'PLATFORM_MISSING'));

-- Versions from an automatic update add the start of their digest to the number, for example 1.0.0+46b97402a900.
alter table registry.game_version
    alter column version type varchar(80);
