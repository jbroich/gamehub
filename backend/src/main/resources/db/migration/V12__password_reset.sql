-- Lets somebody choose a new password with a link from an admin. One at most for each account, a new link replaces it.
create table user_account.password_reset (
    -- ID in Keycloak. The account may never have logged in, so there may be no app_user.
    keycloak_subject varchar(255) primary key,
    -- SHA-256 of the code in the link. The code itself is only shown once.
    code_hash char(64) not null unique,
    expires_at timestamptz not null,
    -- Set while Keycloak changes the password, so that two requests cannot use the same link.
    claimed_at timestamptz
);
