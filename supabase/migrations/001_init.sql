-- Maddie's 30th Wine Tasting schema
-- Run this in the Supabase SQL editor (or via CLI) once.

create extension if not exists "pgcrypto";

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Maddie''s 30th',
  phase text not null default 'setup'
    check (phase in ('setup', 'checkin', 'briefing', 'play', 'ceremony')),
  current_round int not null default 0,
  timer_ends_at timestamptz,
  timer_remaining_ms int,
  created_at timestamptz not null default now()
);

create table if not exists teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  join_token text not null unique,
  claimed_by text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists guests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  name text not null,
  team_id uuid references teams(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists bottles (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  guest_id uuid not null references guests(id) on delete cascade unique,
  number int not null check (number between 1 and 100),
  price_pence int not null check (price_pence >= 0),
  created_at timestamptz not null default now(),
  unique (event_id, number)
);

create table if not exists votes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  bottle_id uuid not null references bottles(id) on delete cascade,
  category text not null,
  created_at timestamptz not null default now(),
  unique (team_id, bottle_id, category)
);

create index if not exists teams_event_id_idx on teams(event_id);
create index if not exists guests_event_id_idx on guests(event_id);
create index if not exists bottles_event_id_idx on bottles(event_id);
create index if not exists votes_bottle_id_idx on votes(bottle_id);
create index if not exists votes_team_id_idx on votes(team_id);

-- Open RLS for a private party URL (host mutations still go through password-protected API).
alter table events enable row level security;
alter table teams enable row level security;
alter table guests enable row level security;
alter table bottles enable row level security;
alter table votes enable row level security;

create policy "Public read events" on events for select using (true);
create policy "Public read teams" on teams for select using (true);
create policy "Public read guests" on guests for select using (true);
create policy "Public read bottles" on bottles for select using (true);
create policy "Public read votes" on votes for select using (true);

create policy "Service write events" on events for all using (true) with check (true);
create policy "Service write teams" on teams for all using (true) with check (true);
create policy "Service write guests" on guests for all using (true) with check (true);
create policy "Service write bottles" on bottles for all using (true) with check (true);
create policy "Service write votes" on votes for all using (true) with check (true);

-- Realtime
alter publication supabase_realtime add table events;
alter publication supabase_realtime add table teams;
alter publication supabase_realtime add table guests;
alter publication supabase_realtime add table bottles;
alter publication supabase_realtime add table votes;
