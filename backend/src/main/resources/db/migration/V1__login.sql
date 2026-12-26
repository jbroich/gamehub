create schema user_account;

-- Deliberately no email address and no real name, see ADR 017.
create table user_account.app_user (
    id uuid primary key,
    keycloak_subject varchar(255) not null unique,
    display_name varchar(80) not null,
    created_at timestamptz not null
);

-- Tables of Spring Session in the structure it expects.
create table platform.spring_session (
    primary_id char(36) not null primary key,
    session_id char(36) not null,
    creation_time bigint not null,
    last_access_time bigint not null,
    max_inactive_interval int not null,
    expiry_time bigint not null,
    principal_name varchar(255)
);

create unique index spring_session_session_id on platform.spring_session (session_id);
create index spring_session_expiry_time on platform.spring_session (expiry_time);
create index spring_session_principal_name on platform.spring_session (principal_name);

create table platform.spring_session_attributes (
    session_primary_id char(36) not null references platform.spring_session (primary_id) on delete cascade,
    attribute_name varchar(200) not null,
    attribute_bytes bytea not null,
    primary key (session_primary_id, attribute_name)
);
