-- What the new account may do. Everybody who was invited before this existed is a player.
alter table user_account.invitation
    add column role varchar(20) not null default 'PLAYER' check (role in ('PLAYER', 'DEVELOPER', 'ADMIN'));

alter table user_account.invitation
    alter column role drop default;
