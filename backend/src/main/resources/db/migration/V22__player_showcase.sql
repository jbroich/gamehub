alter table statistics.wardrobe
    add column share_look boolean not null default false,
    add column favorite_game text;

create table statistics.featured_achievement (
    user_id uuid not null references statistics.wardrobe(user_id) on delete cascade,
    achievement text not null,
    primary key (user_id, achievement)
);
