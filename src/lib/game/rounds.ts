/**
 * Pure round + timer rules. No database or React here, so it can be unit tested
 * and shared by the server (API routes) and the browser (host + team screens).
 */

export type RoundKind = "tasting" | "cocktail";

export interface RoundDef {
  /** 1-based position in the evening; this is what `events.current_round` stores. */
  id: number;
  label: string;
  durationMs: number;
  kind: RoundKind;
}

export type OnTimeUp = "wait" | "auto_advance";

export interface RoundSettings {
  tastingRounds: number;
  tastingMinutes: number;
  cocktailEnabled: boolean;
  cocktailMinutes: number;
  /** The cocktail round comes after this tasting round. */
  cocktailAfterRound: number;
  /** "wait" = stop at zero until the host moves on; "auto_advance" = start the next round. */
  onTimeUp: OnTimeUp;
}

export const DEFAULT_ROUND_SETTINGS: RoundSettings = {
  tastingRounds: 5,
  tastingMinutes: 10,
  cocktailEnabled: true,
  cocktailMinutes: 15,
  cocktailAfterRound: 3,
  onTimeUp: "wait",
};

export const ROUND_LIMITS = {
  tastingRounds: { min: 1, max: 12 },
  minutes: { min: 1, max: 60 },
} as const;

/** Seconds the "Time's up" screen shows before an auto-advance starts the next round. */
export const AUTO_ADVANCE_GRACE_MS = 10_000;

const MINUTE = 60_000;

export type SettingsResult =
  | { ok: true; settings: RoundSettings }
  | { ok: false; error: string };

function intInRange(
  value: unknown,
  min: number,
  max: number,
  name: string,
): number | string {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n)) {
    return `${name} must be a whole number`;
  }
  if (n < min || n > max) return `${name} must be between ${min} and ${max}`;
  return n;
}

/** Strict check for settings sent by the host. Missing fields take defaults. */
export function validateRoundSettings(input: unknown): SettingsResult {
  if (input == null || typeof input !== "object") {
    return { ok: false, error: "Settings must be an object" };
  }
  const raw = { ...DEFAULT_ROUND_SETTINGS, ...(input as Partial<RoundSettings>) };
  const { min: rMin, max: rMax } = ROUND_LIMITS.tastingRounds;
  const { min: mMin, max: mMax } = ROUND_LIMITS.minutes;

  const tastingRounds = intInRange(raw.tastingRounds, rMin, rMax, "Tasting rounds");
  if (typeof tastingRounds === "string") return { ok: false, error: tastingRounds };
  const tastingMinutes = intInRange(raw.tastingMinutes, mMin, mMax, "Tasting minutes");
  if (typeof tastingMinutes === "string") return { ok: false, error: tastingMinutes };
  const cocktailMinutes = intInRange(raw.cocktailMinutes, mMin, mMax, "Cocktail minutes");
  if (typeof cocktailMinutes === "string") return { ok: false, error: cocktailMinutes };

  if (typeof raw.cocktailEnabled !== "boolean") {
    return { ok: false, error: "Cocktail round must be on or off" };
  }
  const cocktailEnabled = raw.cocktailEnabled && tastingRounds >= 2;

  let cocktailAfterRound = DEFAULT_ROUND_SETTINGS.cocktailAfterRound;
  if (cocktailEnabled) {
    const after = intInRange(
      raw.cocktailAfterRound,
      1,
      tastingRounds - 1,
      "Cocktail round position",
    );
    if (typeof after === "string") return { ok: false, error: after };
    cocktailAfterRound = after;
  } else {
    cocktailAfterRound = Math.min(
      Math.max(1, Number(raw.cocktailAfterRound) || 1),
      Math.max(1, tastingRounds - 1),
    );
  }

  if (raw.onTimeUp !== "wait" && raw.onTimeUp !== "auto_advance") {
    return { ok: false, error: "Unknown time-up behaviour" };
  }

  return {
    ok: true,
    settings: {
      tastingRounds,
      tastingMinutes,
      cocktailEnabled,
      cocktailMinutes,
      cocktailAfterRound,
      onTimeUp: raw.onTimeUp,
    },
  };
}

/** Lenient read of whatever is stored in the database: bad or missing values fall back to defaults. */
export function readRoundSettings(stored: unknown): RoundSettings {
  if (stored == null || typeof stored !== "object") return { ...DEFAULT_ROUND_SETTINGS };
  const result = validateRoundSettings(stored);
  return result.ok ? result.settings : { ...DEFAULT_ROUND_SETTINGS };
}

/** Turn settings into the ordered list of rounds for the evening. */
export function buildRounds(settings: RoundSettings): RoundDef[] {
  const rounds: RoundDef[] = [];
  for (let tasting = 1; tasting <= settings.tastingRounds; tasting++) {
    rounds.push({
      id: rounds.length + 1,
      label: `Round ${tasting}`,
      durationMs: settings.tastingMinutes * MINUTE,
      kind: "tasting",
    });
    if (
      settings.cocktailEnabled &&
      tasting === settings.cocktailAfterRound &&
      tasting < settings.tastingRounds
    ) {
      rounds.push({
        id: rounds.length + 1,
        label: "Cocktail Round",
        durationMs: settings.cocktailMinutes * MINUTE,
        kind: "cocktail",
      });
    }
  }
  return rounds;
}

export function getRound(rounds: RoundDef[], id: number): RoundDef {
  return rounds.find((r) => r.id === id) ?? rounds[0];
}

export function totalDurationMs(rounds: RoundDef[]): number {
  return rounds.reduce((sum, r) => sum + r.durationMs, 0);
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.round(ms / MINUTE);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m.toString().padStart(2, "0")} min`;
}

export type RoundStatus = "ready" | "running" | "paused" | "time_up";

export interface TimerFields {
  timer_ends_at: string | null;
  timer_remaining_ms: number | null;
}

export function roundStatus(timer: TimerFields, nowMs: number): RoundStatus {
  if (timer.timer_ends_at) {
    return new Date(timer.timer_ends_at).getTime() <= nowMs ? "time_up" : "running";
  }
  if (timer.timer_remaining_ms != null && timer.timer_remaining_ms > 0) {
    return "paused";
  }
  return "ready";
}

export interface AutoAdvanceInput extends TimerFields {
  phase: string;
  current_round: number;
}

/**
 * If the game is set to auto-advance and the current round's time ran out
 * (plus a short grace period for the "Time's up" screen), return the patch
 * that starts the next round. Otherwise null. The last round never auto-advances.
 */
export function autoAdvancePatch(
  event: AutoAdvanceInput,
  settings: RoundSettings,
  rounds: RoundDef[],
  nowMs: number,
): { current_round: number; timer_ends_at: string; timer_remaining_ms: null } | null {
  if (settings.onTimeUp !== "auto_advance") return null;
  if (event.phase !== "play" || !event.timer_ends_at) return null;
  const endsAt = new Date(event.timer_ends_at).getTime();
  if (nowMs < endsAt + AUTO_ADVANCE_GRACE_MS) return null;
  const next = rounds.find((r) => r.id === event.current_round + 1);
  if (!next) return null;
  return {
    current_round: next.id,
    timer_ends_at: new Date(nowMs + next.durationMs).toISOString(),
    timer_remaining_ms: null,
  };
}
