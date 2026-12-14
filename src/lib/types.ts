import type { RoundDef, RoundSettings } from "./game/rounds";

export type EventPhase =
  | "setup"
  | "checkin"
  | "briefing"
  | "play"
  | "ceremony";

export type VoteCategory =
  | "crowd_favourite"
  | "best_for_party"
  | "impress_date"
  | "drunk_fast"
  | "what_was_that"
  | "cause_regret"
  | "best_for_cooking"
  | "tac_yak";

export interface EventRow {
  id: string;
  name: string;
  phase: EventPhase;
  current_round: number;
  timer_ends_at: string | null;
  timer_remaining_ms: number | null;
  /** Raw stored round settings; read through readRoundSettings(). */
  settings?: Partial<RoundSettings> | null;
  created_at: string;
}

export interface TeamRow {
  id: string;
  event_id: string;
  name: string;
  join_token: string;
  claimed_by: string | null;
  sort_order: number;
  created_at: string;
}

export interface GuestRow {
  id: string;
  event_id: string;
  name: string;
  team_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface BottleRow {
  id: string;
  event_id: string;
  guest_id: string;
  number: number;
  price_pence: number;
  created_at: string;
}

export interface VoteRow {
  id: string;
  team_id: string;
  bottle_id: string;
  category: VoteCategory;
  created_at: string;
}

export interface BottleWithGuest extends BottleRow {
  guest?: GuestRow | null;
}

export interface PartySnapshot {
  event: EventRow;
  teams: TeamRow[];
  guests: GuestRow[];
  bottles: BottleWithGuest[];
  votes: VoteRow[];
  /** Validated round settings for this event (defaults filled in). */
  round_settings: RoundSettings;
  /** Rounds built from round_settings. */
  rounds: RoundDef[];
  /** Server clock when the snapshot was made, so phones can correct their own clocks. */
  server_now: string;
}

/** Snapshot as loaded from storage, before round rules are applied. */
export type StoredSnapshot = Omit<
  PartySnapshot,
  "round_settings" | "rounds" | "server_now"
>;
