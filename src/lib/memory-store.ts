import { nanoid } from "nanoid";
import {
  DEFAULT_TEAM_NAMES,
  defaultTeamName,
  isLegacyTeamName,
} from "./constants";
import type {
  BottleRow,
  EventRow,
  GuestRow,
  StoredSnapshot,
  TeamRow,
  VoteCategory,
  VoteRow,
} from "./types";

function uid(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

interface MemoryDb {
  event: EventRow | null;
  teams: TeamRow[];
  guests: GuestRow[];
  bottles: BottleRow[];
  votes: VoteRow[];
}

declare global {
  // eslint-disable-next-line no-var
  var __maddieMemoryDb: MemoryDb | undefined;
}

function db(): MemoryDb {
  if (!global.__maddieMemoryDb) {
    global.__maddieMemoryDb = {
      event: null,
      teams: [],
      guests: [],
      bottles: [],
      votes: [],
    };
  }
  return global.__maddieMemoryDb;
}

export async function memoryEnsureEvent(): Promise<EventRow> {
  const store = db();
  if (store.event) return store.event;

  const event: EventRow = {
    id: uid(),
    name: "Maddie's 30th",
    phase: "setup",
    current_round: 0,
    timer_ends_at: null,
    timer_remaining_ms: null,
    settings: {},
    created_at: now(),
  };
  store.event = event;
  store.teams = DEFAULT_TEAM_NAMES.map((name, i) => ({
    id: uid(),
    event_id: event.id,
    name,
    join_token: nanoid(10),
    claimed_by: null,
    sort_order: i,
    created_at: now(),
  }));
  return event;
}

export async function memoryGetSnapshot(): Promise<StoredSnapshot> {
  const event = await memoryEnsureEvent();
  const store = db();

  store.teams = store.teams.map((team) => {
    const expected = defaultTeamName(team.sort_order);
    const legacy = isLegacyTeamName(team.name);
    if (legacy) {
      return { ...team, name: expected, claimed_by: null };
    }
    if (!team.claimed_by && team.name !== expected) {
      return { ...team, name: expected };
    }
    return team;
  });

  const guests = [...store.guests].sort((a, b) => a.name.localeCompare(b.name));
  const bottles = store.bottles.map((b) => ({
    ...b,
    guest: guests.find((g) => g.id === b.guest_id) ?? null,
  }));
  return {
    event,
    teams: [...store.teams].sort((a, b) => a.sort_order - b.sort_order),
    guests,
    bottles,
    votes: [...store.votes],
  };
}

export async function memoryUpdateEvent(
  patch: Partial<
    Pick<
      EventRow,
      | "phase"
      | "current_round"
      | "timer_ends_at"
      | "timer_remaining_ms"
      | "name"
      | "settings"
    >
  >,
): Promise<EventRow> {
  const event = await memoryEnsureEvent();
  const store = db();
  store.event = { ...event, ...patch };
  return store.event;
}

/** Update the event only when `check` passes against its current value. */
export async function memoryUpdateEventIf(
  check: (event: EventRow) => boolean,
  patch: Partial<EventRow>,
): Promise<EventRow> {
  const event = await memoryEnsureEvent();
  if (!check(event)) return event;
  const store = db();
  store.event = { ...event, ...patch };
  return store.event;
}

export async function memoryAddGuest(
  name: string,
  teamId: string | null,
  notes?: string,
): Promise<GuestRow> {
  const event = await memoryEnsureEvent();
  const store = db();
  const guest: GuestRow = {
    id: uid(),
    event_id: event.id,
    name: name.trim(),
    team_id: teamId,
    notes: notes?.trim() || null,
    created_at: now(),
  };
  store.guests.push(guest);
  return guest;
}

export async function memoryUpdateGuest(
  id: string,
  patch: Partial<Pick<GuestRow, "name" | "team_id" | "notes">>,
): Promise<GuestRow> {
  const store = db();
  const idx = store.guests.findIndex((g) => g.id === id);
  if (idx < 0) throw new Error("Guest not found");
  const next = { ...store.guests[idx] };
  if (patch.name !== undefined) next.name = patch.name;
  if (patch.team_id !== undefined) next.team_id = patch.team_id;
  if (patch.notes !== undefined) next.notes = patch.notes;
  store.guests[idx] = next;
  return store.guests[idx];
}

export async function memoryDeleteGuest(id: string): Promise<void> {
  const store = db();
  store.guests = store.guests.filter((g) => g.id !== id);
  store.bottles = store.bottles.filter((b) => b.guest_id !== id);
}

export async function memoryUpdateTeam(
  id: string,
  patch: Partial<Pick<TeamRow, "name" | "claimed_by">>,
): Promise<TeamRow> {
  const store = db();
  const idx = store.teams.findIndex((t) => t.id === id);
  if (idx < 0) throw new Error("Team not found");
  store.teams[idx] = { ...store.teams[idx], ...patch };
  return store.teams[idx];
}

export async function memoryClaimTeam(
  token: string,
  claimedBy: string,
): Promise<TeamRow> {
  const store = db();
  await memoryEnsureEvent();
  const idx = store.teams.findIndex((t) => t.join_token === token);
  if (idx < 0) throw new Error("Invalid team code");
  if (store.teams[idx].claimed_by) throw new Error("Team already claimed");

  store.teams[idx] = {
    ...store.teams[idx],
    claimed_by: claimedBy.trim(),
  };
  return store.teams[idx];
}

export async function memoryRenameTeamByToken(
  token: string,
  teamName: string,
): Promise<TeamRow> {
  const store = db();
  await memoryEnsureEvent();
  const idx = store.teams.findIndex((t) => t.join_token === token);
  if (idx < 0) throw new Error("Invalid team code");
  if (!store.teams[idx].claimed_by) {
    throw new Error("Claim the team before renaming");
  }

  const name = teamName.trim();
  if (!name) throw new Error("Team name required");
  if (name.length > 40) throw new Error("Team name is too long");
  const taken = store.teams.some(
    (t, i) => i !== idx && t.name.toLowerCase() === name.toLowerCase(),
  );
  if (taken) throw new Error("That team name is already taken");

  store.teams[idx] = { ...store.teams[idx], name };
  return store.teams[idx];
}

export async function memoryCheckInBottle(
  guestId: string,
  pricePence: number,
): Promise<BottleRow> {
  const event = await memoryEnsureEvent();
  const store = db();
  const guest = store.guests.find((g) => g.id === guestId);
  if (!guest) throw new Error("Guest not found");
  if (store.bottles.some((b) => b.guest_id === guestId)) {
    throw new Error("Guest already checked in a bottle");
  }

  const used = new Set(store.bottles.map((b) => b.number));
  const available: number[] = [];
  for (let n = 1; n <= 100; n++) {
    if (!used.has(n)) available.push(n);
  }
  if (available.length === 0) throw new Error("No bottle numbers left");
  const number = available[Math.floor(Math.random() * available.length)];

  const bottle: BottleRow = {
    id: uid(),
    event_id: event.id,
    guest_id: guestId,
    number,
    price_pence: pricePence,
    created_at: now(),
  };
  store.bottles.push(bottle);
  return bottle;
}

export async function memoryUpdateBottle(
  id: string,
  patch: Partial<Pick<BottleRow, "price_pence" | "number">>,
): Promise<BottleRow> {
  const store = db();
  const idx = store.bottles.findIndex((b) => b.id === id);
  if (idx < 0) throw new Error("Bottle not found");
  if (patch.number != null) {
    const clash = store.bottles.some(
      (b) => b.id !== id && b.number === patch.number,
    );
    if (clash) throw new Error("Bottle number already in use");
  }
  store.bottles[idx] = { ...store.bottles[idx], ...patch };
  return store.bottles[idx];
}

export async function memorySetVote(
  teamId: string,
  bottleId: string,
  category: VoteCategory,
  enabled: boolean,
): Promise<void> {
  const store = db();
  const existing = store.votes.findIndex(
    (v) =>
      v.team_id === teamId &&
      v.bottle_id === bottleId &&
      v.category === category,
  );
  if (enabled) {
    if (existing >= 0) return;
    store.votes.push({
      id: uid(),
      team_id: teamId,
      bottle_id: bottleId,
      category,
      created_at: now(),
    });
  } else if (existing >= 0) {
    store.votes.splice(existing, 1);
  }
}

export async function memoryDeleteBottle(id: string): Promise<void> {
  const store = db();
  store.bottles = store.bottles.filter((b) => b.id !== id);
  store.votes = store.votes.filter((v) => v.bottle_id !== id);
}

export async function memoryResetClaims(): Promise<void> {
  const store = db();
  store.teams = store.teams.map((t) => ({
    ...t,
    claimed_by: null,
    name: defaultTeamName(t.sort_order),
  }));
}
