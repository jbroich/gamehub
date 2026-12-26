-- Null until the player or their browser has chosen one.
alter table user_account.app_user
    add column language varchar(2) check (language in ('DE', 'EN'));
