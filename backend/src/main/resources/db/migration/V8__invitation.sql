-- Nobody can register without one. Deliberately without a note who it is for, because that would be personal data.
create table user_account.invitation (
    id uuid primary key,
    -- SHA-256 of the code in the link. The code itself is only shown once.
    code_hash char(64) not null unique,
    created_at timestamptz not null,
    expires_at timestamptz not null,
    -- Set while Keycloak creates the account, so that two requests cannot use the same invitation.
    -- Afterwards the invitation is deleted.
    claimed_at timestamptz
);
