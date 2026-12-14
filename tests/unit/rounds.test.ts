import { describe, expect, it } from "vitest";
import {
  AUTO_ADVANCE_GRACE_MS,
  autoAdvancePatch,
  buildRounds,
  DEFAULT_ROUND_SETTINGS,
  formatDuration,
  readRoundSettings,
  roundStatus,
  totalDurationMs,
  validateRoundSettings,
  type RoundSettings,
} from "@/lib/game/rounds";

const s = (patch: Partial<RoundSettings> = {}): RoundSettings => ({
  ...DEFAULT_ROUND_SETTINGS,
  ...patch,
});

describe("buildRounds", () => {
  it("matches the party-night format by default", () => {
    const rounds = buildRounds(DEFAULT_ROUND_SETTINGS);
    expect(rounds.map((r) => r.label)).toEqual([
      "Round 1",
      "Round 2",
      "Round 3",
      "Cocktail Round",
      "Round 4",
      "Round 5",
    ]);
    expect(rounds.map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rounds[3]).toMatchObject({ kind: "cocktail", durationMs: 15 * 60_000 });
    expect(totalDurationMs(rounds)).toBe(65 * 60_000);
  });

  it("numbers tasting rounds straight through with no cocktail round", () => {
    const rounds = buildRounds(s({ cocktailEnabled: false, tastingRounds: 4 }));
    expect(rounds.map((r) => r.label)).toEqual(["Round 1", "Round 2", "Round 3", "Round 4"]);
    expect(rounds.every((r) => r.kind === "tasting")).toBe(true);
  });

  it("uses the host's tasting length", () => {
    const rounds = buildRounds(s({ tastingMinutes: 7, cocktailEnabled: false }));
    expect(rounds.every((r) => r.durationMs === 7 * 60_000)).toBe(true);
  });

  it("puts the cocktail round after the chosen round", () => {
    const rounds = buildRounds(s({ tastingRounds: 3, cocktailAfterRound: 2 }));
    expect(rounds.map((r) => r.kind)).toEqual(["tasting", "tasting", "cocktail", "tasting"]);
  });

  it("handles a single round", () => {
    const rounds = buildRounds(s({ tastingRounds: 1, cocktailEnabled: false }));
    expect(rounds).toHaveLength(1);
  });
});

describe("validateRoundSettings", () => {
  it("accepts defaults and fills missing fields", () => {
    expect(validateRoundSettings({})).toEqual({ ok: true, settings: DEFAULT_ROUND_SETTINGS });
  });

  it("rejects out-of-range values", () => {
    expect(validateRoundSettings({ tastingMinutes: 0 }).ok).toBe(false);
    expect(validateRoundSettings({ tastingRounds: 13 }).ok).toBe(false);
    expect(validateRoundSettings({ tastingMinutes: 2.5 }).ok).toBe(false);
    expect(validateRoundSettings({ onTimeUp: "explode" }).ok).toBe(false);
  });

  it("rejects a cocktail round after the last tasting round", () => {
    const r = validateRoundSettings({ tastingRounds: 3, cocktailAfterRound: 3 });
    expect(r.ok).toBe(false);
  });

  it("turns the cocktail round off when there is only one tasting round", () => {
    const r = validateRoundSettings({ tastingRounds: 1, cocktailEnabled: true });
    expect(r).toMatchObject({ ok: true, settings: { cocktailEnabled: false } });
  });

  it("falls back to defaults when stored settings are junk", () => {
    expect(readRoundSettings(null)).toEqual(DEFAULT_ROUND_SETTINGS);
    expect(readRoundSettings({ tastingMinutes: -4 })).toEqual(DEFAULT_ROUND_SETTINGS);
  });
});

describe("roundStatus", () => {
  const now = Date.parse("2026-12-14T20:00:00Z");
  it("is ready with no timer", () => {
    expect(roundStatus({ timer_ends_at: null, timer_remaining_ms: null }, now)).toBe("ready");
  });
  it("is running before the end time", () => {
    const ends = new Date(now + 1000).toISOString();
    expect(roundStatus({ timer_ends_at: ends, timer_remaining_ms: null }, now)).toBe("running");
  });
  it("is time_up once the end time passes (the party-night bug)", () => {
    const ends = new Date(now - 1).toISOString();
    expect(roundStatus({ timer_ends_at: ends, timer_remaining_ms: null }, now)).toBe("time_up");
    expect(roundStatus({ timer_ends_at: new Date(now).toISOString(), timer_remaining_ms: null }, now)).toBe("time_up");
  });
  it("is paused with time left over", () => {
    expect(roundStatus({ timer_ends_at: null, timer_remaining_ms: 5000 }, now)).toBe("paused");
  });
});

describe("autoAdvancePatch", () => {
  const rounds = buildRounds(DEFAULT_ROUND_SETTINGS);
  const now = Date.parse("2026-12-14T20:00:00Z");
  const expired = (msAgo: number) => ({
    phase: "play",
    current_round: 2,
    timer_ends_at: new Date(now - msAgo).toISOString(),
    timer_remaining_ms: null,
  });
  const auto = s({ onTimeUp: "auto_advance" });

  it("does nothing in wait mode", () => {
    expect(autoAdvancePatch(expired(60_000), DEFAULT_ROUND_SETTINGS, rounds, now)).toBeNull();
  });

  it("waits for the grace period so 'Time's up' is visible", () => {
    expect(autoAdvancePatch(expired(AUTO_ADVANCE_GRACE_MS - 1), auto, rounds, now)).toBeNull();
  });

  it("starts the next round with its own length", () => {
    const patch = autoAdvancePatch({ ...expired(AUTO_ADVANCE_GRACE_MS), current_round: 3 }, auto, rounds, now);
    expect(patch).toEqual({
      current_round: 4,
      timer_ends_at: new Date(now + 15 * 60_000).toISOString(),
      timer_remaining_ms: null,
    });
  });

  it("never advances past the last round", () => {
    expect(autoAdvancePatch({ ...expired(60_000), current_round: 6 }, auto, rounds, now)).toBeNull();
  });

  it("ignores paused or not-playing games", () => {
    expect(autoAdvancePatch({ ...expired(60_000), phase: "ceremony" }, auto, rounds, now)).toBeNull();
    expect(
      autoAdvancePatch({ ...expired(60_000), timer_ends_at: null, timer_remaining_ms: 3000 }, auto, rounds, now),
    ).toBeNull();
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(45 * 60_000)).toBe("45 min");
    expect(formatDuration(65 * 60_000)).toBe("1 h 05 min");
    expect(formatDuration(120 * 60_000)).toBe("2 h");
  });
});
