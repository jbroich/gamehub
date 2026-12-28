-- With which the hub proves to the push services who it is. Created by the hub itself, there is exactly one.
create table lobby.push_key (
    only_one boolean primary key default true check (only_one),
    -- Encoded as X.509 and PKCS #8.
    public_key bytea not null,
    private_key bytea not null
);

-- A browser of a player that receives calls even if no page of the hub is open.
create table lobby.push_subscription (
    id uuid primary key,
    -- ID in the module user.
    user_id uuid not null,
    -- Whoever knows this address could send something there, so it must not appear in any log.
    endpoint varchar(1000) not null unique,
    -- Both come from the browser and are needed to encrypt messages that only it can read.
    public_key bytea not null,
    auth_secret bytea not null,
    created_at timestamptz not null
);

create index push_subscription_user on lobby.push_subscription (user_id, created_at);
