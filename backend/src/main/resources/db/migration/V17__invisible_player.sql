-- Who does not want others to see that they are online. Everybody else is shown.
create table lobby.invisible_player (
    -- ID in the module user.
    user_id uuid primary key
);
