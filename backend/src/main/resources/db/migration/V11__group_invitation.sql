-- An invitation can be for one person or for a group. Every use counts from the moment on in which Keycloak starts to
-- create the account, so that several requests at the same time cannot create too many.
alter table user_account.invitation
    add column max_uses int not null default 1 check (max_uses >= 1),
    add column use_count int not null default 0;

update user_account.invitation set use_count = 1 where claimed_at is not null;

alter table user_account.invitation
    alter column max_uses drop default,
    add constraint invitation_use_count check (use_count between 0 and max_uses),
    drop column claimed_at;
