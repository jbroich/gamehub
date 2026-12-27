-- What a player wears, next to what they bought. A missing row means: nothing yet.
create table statistics.wardrobe (
    -- ID in the module user.
    user_id uuid primary key,
    -- Names of items, all null for the look that everybody has at the beginning.
    picture text,
    frame text,
    name_color text,
    title text
);

-- Items that come with an achievement are not in here.
create table statistics.purchase (
    user_id uuid not null references statistics.wardrobe (user_id) on delete cascade,
    item text not null,
    -- What it cost at that time, so that a new price changes nobody's balance.
    price integer not null check (price > 0),
    -- Nobody pays twice for the same item.
    primary key (user_id, item)
);
