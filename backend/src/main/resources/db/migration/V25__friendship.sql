-- Two players who are friends, or one of them has asked the other. One row for both.
create table user_account.friendship (
    id uuid primary key,
    requester_id uuid not null references user_account.app_user (id) on delete cascade,
    addressee_id uuid not null references user_account.app_user (id) on delete cascade,
    requested_at timestamptz not null,
    -- Null as long as it is only a request.
    accepted_at timestamptz,
    -- The addressee does not want to see the request anymore. The requester does not learn about it.
    declined_at timestamptz,
    check (requester_id <> addressee_id),
    check (accepted_at is null or declined_at is null)
);

-- No matter who asked: if both ask at the same time, only one of the requests is stored.
create unique index friendship_pair
    on user_account.friendship (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendship_requester on user_account.friendship (requester_id);
create index friendship_addressee on user_account.friendship (addressee_id);
