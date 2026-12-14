import type { EventPhase, VoteCategory } from "./types";

export const MAX_BOTTLE_PRICE_POUNDS = 15;
export const BOTTLE_NUMBER_MAX = 100;

export function formatTimerLabel(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export const DEFAULT_TEAM_NAMES = [
  "Team 1",
  "Team 2",
  "Team 3",
  "Team 4",
  "Team 5",
] as const;

/** Old wine-themed defaults — rewrite these to Team 1–5 when found. */
export const LEGACY_TEAM_NAMES = [
  "Team Merlot",
  "Team Riesling",
  "Team Malbec",
  "Team Prosecco",
  "Team Pinot",
] as const;

export function defaultTeamName(sortOrder: number): string {
  return DEFAULT_TEAM_NAMES[sortOrder] ?? `Team ${sortOrder + 1}`;
}

export function isLegacyTeamName(name: string): boolean {
  return (LEGACY_TEAM_NAMES as readonly string[]).includes(name);
}

export const PHASE_LABELS: Record<EventPhase, string> = {
  setup: "Setup",
  checkin: "Check-in",
  briefing: "Briefing",
  play: "Play",
  ceremony: "Awards ceremony",
};

export const PHASE_ORDER: EventPhase[] = [
  "setup",
  "checkin",
  "briefing",
  "play",
  "ceremony",
];

export const AWARD_DEFS: {
  category: VoteCategory;
  label: string;
  points: number;
  tone: "positive" | "negative";
}[] = [
  { category: "crowd_favourite", label: "Crowd Favourite", points: 3, tone: "positive" },
  { category: "best_for_party", label: "Best for a Party", points: 2, tone: "positive" },
  { category: "impress_date", label: "Best to impress your date", points: 3, tone: "positive" },
  { category: "drunk_fast", label: "Best to get drunk fast", points: 2, tone: "positive" },
  { category: "what_was_that", label: "“What Was That?” Award", points: -3, tone: "negative" },
  { category: "cause_regret", label: "Most Likely to Cause Regret Tomorrow", points: -2, tone: "negative" },
  { category: "best_for_cooking", label: "Best Used for Cooking", points: -1, tone: "negative" },
  { category: "tac_yak", label: "Most likely to cause an immediate tac yak", points: -3, tone: "negative" },
];

export const POINTS_BY_CATEGORY: Record<VoteCategory, number> = Object.fromEntries(
  AWARD_DEFS.map((a) => [a.category, a.points]),
) as Record<VoteCategory, number>;
