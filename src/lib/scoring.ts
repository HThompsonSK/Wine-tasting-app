import { POINTS_BY_CATEGORY } from "./constants";
import type {
  BottleRow,
  GuestRow,
  TeamRow,
  VoteCategory,
  VoteRow,
} from "./types";

export function bottleScore(bottleId: string, votes: VoteRow[]): number {
  return votes
    .filter((v) => v.bottle_id === bottleId)
    .reduce((sum, v) => sum + (POINTS_BY_CATEGORY[v.category] ?? 0), 0);
}

export function teamScore(
  teamId: string,
  guests: GuestRow[],
  bottles: BottleRow[],
  votes: VoteRow[],
): number {
  const guestIds = new Set(
    guests.filter((g) => g.team_id === teamId).map((g) => g.id),
  );
  return bottles
    .filter((b) => guestIds.has(b.guest_id))
    .reduce((sum, b) => sum + bottleScore(b.id, votes), 0);
}

export function formatPounds(pricePence: number): string {
  return `£${(pricePence / 100).toFixed(2)}`;
}

export type AwardKind =
  | "cheapest"
  | "lowest_rated"
  | "losing_team"
  | "winning_team"
  | "top_rated";

export interface BottleAwardResult {
  kind: "cheapest" | "lowest_rated" | "top_rated";
  bottle: BottleRow;
  guest: GuestRow | null;
  team: TeamRow | null;
  score: number;
  price_pence: number;
}

export interface TeamAwardResult {
  kind: "losing_team" | "winning_team";
  team: TeamRow;
  score: number;
}

export type AwardResult = BottleAwardResult | TeamAwardResult;

export function computeAwards(
  teams: TeamRow[],
  guests: GuestRow[],
  bottles: BottleRow[],
  votes: VoteRow[],
): AwardResult[] {
  if (bottles.length === 0) return [];

  const scored = bottles.map((b) => ({
    bottle: b,
    score: bottleScore(b.id, votes),
    guest: guests.find((g) => g.id === b.guest_id) ?? null,
    team:
      teams.find(
        (t) => t.id === guests.find((g) => g.id === b.guest_id)?.team_id,
      ) ?? null,
  }));

  const cheapest = [...scored].sort((a, b) => {
    if (a.bottle.price_pence !== b.bottle.price_pence) {
      return a.bottle.price_pence - b.bottle.price_pence;
    }
    return a.bottle.number - b.bottle.number;
  })[0];

  const lowest = [...scored].sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.bottle.number - b.bottle.number;
  })[0];

  const top = [...scored].sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return a.bottle.number - b.bottle.number;
  })[0];

  const teamScores = teams.map((team) => ({
    team,
    score: teamScore(team.id, guests, bottles, votes),
  }));

  const losing = [...teamScores].sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.team.sort_order - b.team.sort_order;
  })[0];

  const winning = [...teamScores].sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return a.team.sort_order - b.team.sort_order;
  })[0];

  const results: AwardResult[] = [
    {
      kind: "cheapest",
      bottle: cheapest.bottle,
      guest: cheapest.guest,
      team: cheapest.team,
      score: cheapest.score,
      price_pence: cheapest.bottle.price_pence,
    },
    {
      kind: "lowest_rated",
      bottle: lowest.bottle,
      guest: lowest.guest,
      team: lowest.team,
      score: lowest.score,
      price_pence: lowest.bottle.price_pence,
    },
  ];

  if (losing) {
    results.push({ kind: "losing_team", team: losing.team, score: losing.score });
  }
  if (winning) {
    results.push({ kind: "winning_team", team: winning.team, score: winning.score });
  }

  results.push({
    kind: "top_rated",
    bottle: top.bottle,
    guest: top.guest,
    team: top.team,
    score: top.score,
    price_pence: top.bottle.price_pence,
  });

  return results;
}

export function votesForBottleByTeam(
  votes: VoteRow[],
  teamId: string,
  bottleId: string,
): Set<VoteCategory> {
  return new Set(
    votes
      .filter((v) => v.team_id === teamId && v.bottle_id === bottleId)
      .map((v) => v.category),
  );
}

export function teamHasScoredBottle(
  votes: VoteRow[],
  teamId: string,
  bottleId: string,
): boolean {
  return votes.some((v) => v.team_id === teamId && v.bottle_id === bottleId);
}
