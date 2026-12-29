-- Whether the hub needs its login to load the image, see ADR 033. Until now, every image had to be public.
alter table registry.game_version
    add column private_image boolean not null default false;
