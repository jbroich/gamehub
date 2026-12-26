-- Lobbies still describe a game that has no active version anymore.
alter table registry.game
    add column last_active_version_id uuid,
    add constraint game_last_active_version foreign key (id, last_active_version_id)
        references registry.game_version (game_id, id);

-- Which version was active before is not known for existing games. The one approved last is the best guess.
update registry.game
set last_active_version_id = coalesce(
    active_version_id,
    (
        select version.id
        from registry.game_version version
        where version.game_id = game.id and version.status = 'RETIRED'
        order by version.reviewed_at desc
        limit 1
    )
);
