create table if not exists feed (version text primary key, loaded_at timestamptz not null default now());

create table if not exists stations (
  id text primary key,
  place smallint not null unique,
  name text not null,
  name_ml text not null,
  name_hi text not null,
  lon double precision not null check (lon between 76 and 77),
  lat double precision not null check (lat between 9 and 11),
  km double precision not null check (km >= 0)
);

create table if not exists services (
  id text primary key,
  days boolean[] not null check (cardinality(days) = 7),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on)
);

create table if not exists line_points (
  place smallint primary key,
  lon double precision not null,
  lat double precision not null,
  km double precision not null
);

create table if not exists trips (
  id text primary key,
  service_id text not null references services (id),
  direction smallint not null check (direction in (0, 1))
);
create index if not exists trips_service on trips (service_id);

create table if not exists stop_times (
  trip_id text not null references trips (id),
  place smallint not null,
  station_id text not null references stations (id),
  arrive integer not null check (arrive >= 0),
  depart integer not null check (depart >= arrive),
  primary key (trip_id, place)
);
create index if not exists stop_times_station on stop_times (station_id, depart);
