-- Host-configurable rounds: tasting length, number of rounds, optional cocktail round,
-- and what happens when the timer reaches zero. Empty object = app defaults.
alter table events
  add column if not exists settings jsonb not null default '{}'::jsonb;
