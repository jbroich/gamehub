create schema registry;

create table registry.game (
    id uuid primary key,
    slug varchar(40) not null unique,
    description text not null,
    -- ID in the module user, or null once the developer deleted their account.
    owner_user_id uuid,
    status varchar(20) not null check (status in ('ACTIVE', 'DISABLED')),
    active_version_id uuid,
    created_at timestamptz not null
);

create index game_owner on registry.game (owner_user_id);

create table registry.game_version (
    id uuid primary key,
    game_id uuid not null references registry.game (id),
    version varchar(64) not null,
    name varchar(60) not null,
    contract_version varchar(10) not null,
    image_reference varchar(400) not null,
    image_digest varchar(71) not null,
    min_players int not null,
    max_players int not null,
    port int not null,
    health_endpoint varchar(200) not null,
    cpu_millis int not null,
    memory_mib int not null,
    max_duration_minutes int not null,
    status varchar(20) not null check (status in ('SUBMITTED', 'APPROVED', 'REJECTED', 'RETIRED')),
    submitted_by uuid,
    submitted_at timestamptz not null,
    reviewed_by uuid,
    reviewed_at timestamptz,
    review_note text,
    unique (game_id, version),
    -- Lets the constraint below make sure that a game only plays its own versions.
    unique (game_id, id)
);

create index game_version_status on registry.game_version (status);

alter table registry.game
    add constraint game_active_version foreign key (id, active_version_id)
        references registry.game_version (game_id, id);

create table registry.game_image (
    game_id uuid primary key references registry.game (id),
    content_type varchar(20) not null,
    data bytea not null,
    updated_at timestamptz not null
);
