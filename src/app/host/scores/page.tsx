"use client";

import { ErrorBanner, HostNav, LoadingScreen } from "@/components/ui";
import { bottleScore, formatPounds, teamScore } from "@/lib/scoring";
import { usePartySnapshot } from "@/lib/use-party";

export default function HostScoresPage() {
  const { snapshot, error, loading } = usePartySnapshot();

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  const { teams, guests, bottles, votes } = snapshot;

  const teamRows = [...teams]
    .map((team) => ({
      team,
      score: teamScore(team.id, guests, bottles, votes),
    }))
    .sort((a, b) => b.score - a.score);

  const bottleRows = [...bottles]
    .map((bottle) => ({
      bottle,
      score: bottleScore(bottle.id, votes),
      guest: guests.find((g) => g.id === bottle.guest_id) ?? null,
    }))
    .sort((a, b) => b.score - a.score);

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="scores" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div>
          <h2 className="font-display text-4xl">Live scores</h2>
          <p className="mt-2 text-magenta/70">
            Team score = sum of scores for bottles brought by that team.
          </p>
        </div>

        <section className="grid gap-3 md:grid-cols-5">
          {teamRows.map(({ team, score }, i) => (
            <div
              key={team.id}
              className="rounded-2xl border border-magenta/15 bg-white/90 p-4"
            >
              <p className="text-xs uppercase tracking-[0.2em] text-magenta/70">
                #{i + 1}
              </p>
              <p className="font-display text-2xl">{team.name}</p>
              <p className="mt-2 font-display text-4xl text-magenta">{score}</p>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-3xl border border-magenta/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-magenta text-white">
              <tr>
                <th className="px-4 py-3">Bottle</th>
                <th className="px-4 py-3">Brought by</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Votes</th>
              </tr>
            </thead>
            <tbody>
              {bottleRows.map(({ bottle, score, guest }) => (
                <tr
                  key={bottle.id}
                  className="border-t border-magenta/15 bg-white/90"
                >
                  <td className="px-4 py-3 font-display text-xl">
                    #{bottle.number}
                  </td>
                  <td className="px-4 py-3">{guest?.name ?? "—"}</td>
                  <td className="px-4 py-3">
                    {formatPounds(bottle.price_pence)}
                  </td>
                  <td className="px-4 py-3 font-semibold">{score}</td>
                  <td className="px-4 py-3 text-magenta/70">
                    {votes.filter((v) => v.bottle_id === bottle.id).length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
