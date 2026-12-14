import { nanoid } from "nanoid";
import {
  DEFAULT_TEAM_NAMES,
  defaultTeamName,
  isLegacyTeamName,
} from "./constants";
import {
  autoAdvancePatch,
  buildRounds,
  readRoundSettings,
  type RoundSettings,
} from "./game/rounds";
import * as memory from "./memory-store";
import { createAdminClient, isMemoryStore } from "./supabase";
import type {
  BottleRow,
  EventPhase,
  EventRow,
  GuestRow,
  PartySnapshot,
  StoredSnapshot,
  TeamRow,
  VoteCategory,
  VoteRow,
} from "./types";

export async function getSnapshot(): Promise<PartySnapshot> {
  const stored = await loadStoredSnapshot();
  const roundSettings = readRoundSettings(stored.event.settings);
  const rounds = buildRounds(roundSettings);
  const nowMs = Date.now();

  let event = stored.event;
  const advance = autoAdvancePatch(event, roundSettings, rounds, nowMs);
  if (advance) event = await advanceRoundIfUnchanged(event, advance);

  return {
    ...stored,
    event,
    round_settings: roundSettings,
    rounds,
    server_now: new Date(nowMs).toISOString(),
  };
}

/**
 * Apply an auto-advance only if nobody else already did. Every polling phone
 * calls getSnapshot, so two requests can spot the same expired round at once;
 * matching on the old round + end time makes the second one a no-op.
 */
async function advanceRoundIfUnchanged(
  event: EventRow,
  patch: Pick<EventRow, "current_round" | "timer_ends_at" | "timer_remaining_ms">,
): Promise<EventRow> {
  if (isMemoryStore()) {
    return memory.memoryUpdateEventIf(
      (e) =>
        e.current_round === event.current_round &&
        e.timer_ends_at === event.timer_ends_at,
      patch,
    );
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("events")
    .update(patch)
    .eq("id", event.id)
    .eq("current_round", event.current_round)
    .eq("timer_ends_at", event.timer_ends_at)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (data) return data as EventRow;

  const { data: latest, error: readError } = await supabase
    .from("events")
    .select("*")
    .eq("id", event.id)
    .single();
  if (readError) throw readError;
  return latest as EventRow;
}

async function loadStoredSnapshot(): Promise<StoredSnapshot> {
  if (isMemoryStore()) return memory.memoryGetSnapshot();

  const supabase = createAdminClient();
  const event = await ensureSupabaseEvent(supabase);
  await syncLegacyTeamNames(supabase, event.id);

  const [teamsRes, guestsRes, bottlesRes, votesRes] = await Promise.all([
    supabase
      .from("teams")
      .select("*")
      .eq("event_id", event.id)
      .order("sort_order"),
    supabase.from("guests").select("*").eq("event_id", event.id).order("name"),
    supabase.from("bottles").select("*").eq("event_id", event.id),
    supabase.from("votes").select("*"),
  ]);

  if (teamsRes.error) throw teamsRes.error;
  if (guestsRes.error) throw guestsRes.error;
  if (bottlesRes.error) throw bottlesRes.error;
  if (votesRes.error) throw votesRes.error;

  const guests = guestsRes.data as GuestRow[];
  const bottles = (bottlesRes.data as BottleRow[]).map((b) => ({
    ...b,
    guest: guests.find((g) => g.id === b.guest_id) ?? null,
  }));

  const teamIds = new Set((teamsRes.data as TeamRow[]).map((t) => t.id));
  const votes = (votesRes.data as VoteRow[]).filter((v) => teamIds.has(v.team_id));

  return {
    event,
    teams: teamsRes.data as TeamRow[],
    guests,
    bottles,
    votes,
  };
}

/** Rewrite leftover wine-themed team names to Team 1–5. */
async function syncLegacyTeamNames(
  supabase: ReturnType<typeof createAdminClient>,
  eventId: string,
): Promise<void> {
  const { data: teams, error } = await supabase
    .from("teams")
    .select("id, name, sort_order, claimed_by")
    .eq("event_id", eventId);
  if (error) throw error;

  for (const team of teams ?? []) {
    const expected = defaultTeamName(team.sort_order as number);
    const legacy = isLegacyTeamName(String(team.name));
    if (!legacy && team.name === expected) continue;
    if (!legacy && team.claimed_by) continue;

    const { error: updateError } = await supabase
      .from("teams")
      .update({
        name: expected,
        ...(legacy ? { claimed_by: null } : {}),
      })
      .eq("id", team.id);
    if (updateError) throw updateError;
  }
}

async function ensureSupabaseEvent(
  supabase: ReturnType<typeof createAdminClient>,
): Promise<EventRow> {
  const { data: existing, error } = await supabase
    .from("events")
    .select("*")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (existing) return existing as EventRow;

  const { data: event, error: createError } = await supabase
    .from("events")
    .insert({ name: "Maddie's 30th" })
    .select("*")
    .single();
  if (createError) throw createError;

  const teams = DEFAULT_TEAM_NAMES.map((name, i) => ({
    event_id: event.id,
    name,
    join_token: nanoid(10),
    sort_order: i,
  }));

  const { error: teamError } = await supabase.from("teams").insert(teams);
  if (teamError) throw teamError;

  return event as EventRow;
}

export async function updateEvent(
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
  if (isMemoryStore()) return memory.memoryUpdateEvent(patch);

  const supabase = createAdminClient();
  const event = await ensureSupabaseEvent(supabase);
  const { data, error } = await supabase
    .from("events")
    .update(patch)
    .eq("id", event.id)
    .select("*")
    .single();
  if (error) throw error;
  return data as EventRow;
}

export async function getEvent(): Promise<EventRow> {
  if (isMemoryStore()) return memory.memoryEnsureEvent();
  return ensureSupabaseEvent(createAdminClient());
}

/** Rounds for the current event, built from its saved settings. */
export async function getRounds() {
  const event = await getEvent();
  return buildRounds(readRoundSettings(event.settings));
}

export async function saveRoundSettings(
  settings: RoundSettings,
): Promise<EventRow> {
  return updateEvent({ settings });
}

export async function setPhase(phase: EventPhase): Promise<EventRow> {
  const totalRounds = (await getRounds()).length;
  return updateEvent({
    phase,
    current_round:
      phase === "play" ? 1 : phase === "ceremony" ? totalRounds : 0,
    timer_ends_at: null,
    timer_remaining_ms: null,
  });
}

export async function addGuest(
  name: string,
  teamId: string | null,
  notes?: string,
): Promise<GuestRow> {
  if (isMemoryStore()) return memory.memoryAddGuest(name, teamId, notes);

  const supabase = createAdminClient();
  const event = await ensureSupabaseEvent(supabase);
  const { data, error } = await supabase
    .from("guests")
    .insert({
      event_id: event.id,
      name: name.trim(),
      team_id: teamId,
      notes: notes?.trim() || null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as GuestRow;
}

export async function updateGuest(
  id: string,
  patch: Partial<Pick<GuestRow, "name" | "team_id" | "notes">>,
): Promise<GuestRow> {
  if (isMemoryStore()) return memory.memoryUpdateGuest(id, patch);

  const supabase = createAdminClient();
  const clean: Record<string, unknown> = {};
  if (patch.name !== undefined) clean.name = patch.name;
  if (patch.team_id !== undefined) clean.team_id = patch.team_id;
  if (patch.notes !== undefined) clean.notes = patch.notes;
  const { data, error } = await supabase
    .from("guests")
    .update(clean)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as GuestRow;
}

export async function deleteGuest(id: string): Promise<void> {
  if (isMemoryStore()) return memory.memoryDeleteGuest(id);

  const supabase = createAdminClient();
  const { error } = await supabase.from("guests").delete().eq("id", id);
  if (error) throw error;
}

export async function updateTeam(
  id: string,
  patch: Partial<Pick<TeamRow, "name" | "claimed_by">>,
): Promise<TeamRow> {
  if (isMemoryStore()) return memory.memoryUpdateTeam(id, patch);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("teams")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as TeamRow;
}

export async function claimTeam(
  token: string,
  claimedBy: string,
): Promise<TeamRow> {
  if (isMemoryStore()) return memory.memoryClaimTeam(token, claimedBy);

  const supabase = createAdminClient();
  const { data: team, error: findError } = await supabase
    .from("teams")
    .select("*")
    .eq("join_token", token)
    .maybeSingle();
  if (findError) throw findError;
  if (!team) throw new Error("Invalid team code");
  if (team.claimed_by) throw new Error("Team already claimed");

  const { data, error } = await supabase
    .from("teams")
    .update({ claimed_by: claimedBy.trim() })
    .eq("id", team.id)
    .select("*")
    .single();
  if (error) throw error;
  return data as TeamRow;
}

export async function renameTeamByToken(
  token: string,
  teamName: string,
): Promise<TeamRow> {
  if (isMemoryStore()) {
    return memory.memoryRenameTeamByToken(token, teamName);
  }

  const supabase = createAdminClient();
  const { data: team, error: findError } = await supabase
    .from("teams")
    .select("*")
    .eq("join_token", token)
    .maybeSingle();
  if (findError) throw findError;
  if (!team) throw new Error("Invalid team code");
  if (!team.claimed_by) throw new Error("Claim the team before renaming");

  const name = teamName.trim();
  if (!name) throw new Error("Team name required");
  if (name.length > 40) throw new Error("Team name is too long");

  const { data: clash } = await supabase
    .from("teams")
    .select("id")
    .eq("event_id", team.event_id)
    .ilike("name", name)
    .neq("id", team.id)
    .maybeSingle();
  if (clash) throw new Error("That team name is already taken");

  const { data, error } = await supabase
    .from("teams")
    .update({ name })
    .eq("id", team.id)
    .select("*")
    .single();
  if (error) throw error;
  return data as TeamRow;
}

export async function resetTeamClaims(): Promise<void> {
  if (isMemoryStore()) return memory.memoryResetClaims();

  const supabase = createAdminClient();
  const event = await ensureSupabaseEvent(supabase);
  const { data: teams, error: listError } = await supabase
    .from("teams")
    .select("id, sort_order")
    .eq("event_id", event.id);
  if (listError) throw listError;

  for (const team of teams ?? []) {
    const { error } = await supabase
      .from("teams")
      .update({
        claimed_by: null,
        name: defaultTeamName(team.sort_order as number),
      })
      .eq("id", team.id);
    if (error) throw error;
  }
}

export async function checkInBottle(
  guestId: string,
  pricePence: number,
): Promise<BottleRow> {
  if (isMemoryStore()) return memory.memoryCheckInBottle(guestId, pricePence);

  const supabase = createAdminClient();
  const event = await ensureSupabaseEvent(supabase);

  const { data: existing } = await supabase
    .from("bottles")
    .select("id")
    .eq("guest_id", guestId)
    .maybeSingle();
  if (existing) throw new Error("Guest already checked in a bottle");

  const { data: usedRows, error: usedError } = await supabase
    .from("bottles")
    .select("number")
    .eq("event_id", event.id);
  if (usedError) throw usedError;

  const used = new Set((usedRows ?? []).map((r) => r.number as number));
  const available: number[] = [];
  for (let n = 1; n <= 100; n++) {
    if (!used.has(n)) available.push(n);
  }
  if (available.length === 0) throw new Error("No bottle numbers left");
  const number = available[Math.floor(Math.random() * available.length)];

  const { data, error } = await supabase
    .from("bottles")
    .insert({
      event_id: event.id,
      guest_id: guestId,
      number,
      price_pence: pricePence,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as BottleRow;
}

export async function updateBottle(
  id: string,
  patch: Partial<Pick<BottleRow, "price_pence" | "number">>,
): Promise<BottleRow> {
  if (isMemoryStore()) return memory.memoryUpdateBottle(id, patch);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("bottles")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as BottleRow;
}

export async function deleteBottle(id: string): Promise<void> {
  if (isMemoryStore()) return memory.memoryDeleteBottle(id);

  const supabase = createAdminClient();
  const { error } = await supabase.from("bottles").delete().eq("id", id);
  if (error) throw error;
}

export async function setVote(
  teamId: string,
  bottleId: string,
  category: VoteCategory,
  enabled: boolean,
): Promise<void> {
  if (isMemoryStore()) {
    return memory.memorySetVote(teamId, bottleId, category, enabled);
  }

  const supabase = createAdminClient();
  if (enabled) {
    const { error } = await supabase.from("votes").upsert(
      { team_id: teamId, bottle_id: bottleId, category },
      { onConflict: "team_id,bottle_id,category" },
    );
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("votes")
      .delete()
      .eq("team_id", teamId)
      .eq("bottle_id", bottleId)
      .eq("category", category);
    if (error) throw error;
  }
}

export async function getTeamByToken(token: string): Promise<TeamRow | null> {
  const snapshot = await getSnapshot();
  return snapshot.teams.find((t) => t.join_token === token) ?? null;
}
