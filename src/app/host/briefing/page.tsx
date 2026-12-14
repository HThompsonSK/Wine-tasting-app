"use client";

import { ErrorBanner, HostNav, LoadingScreen } from "@/components/ui";
import { usePartySnapshot } from "@/lib/use-party";

export default function HostBriefingPage() {
  const { snapshot, error, loading, refresh } = usePartySnapshot();

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="briefing" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10">
        <div className="text-center">
          <p className="text-xs uppercase tracking-[0.3em] text-magenta/70">
            Maddie is Thirtyy
          </p>
          <h2 className="mt-3 font-display text-5xl sm:text-6xl">Your teams</h2>
          <p className="mx-auto mt-3 max-w-xl text-magenta/70">
            Find your name, then have one person scan your team QR, claim the
            phone, and choose a team name.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {snapshot.teams.map((team) => {
            const members = snapshot.guests.filter((g) => g.team_id === team.id);
            return (
              <div
                key={team.id}
                className="animate-rise rounded-3xl border border-lime bg-white/95 p-6"
              >
                <h3 className="font-display text-3xl text-magenta">{team.name}</h3>
                <p className="mt-1 text-sm text-magenta/60">
                  {team.claimed_by
                    ? `Phone claimed by ${team.claimed_by}`
                    : "Waiting for phone claim"}
                </p>
                <ul className="mt-5 space-y-2">
                  {members.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-xl bg-white/90 px-3 py-2 text-lg"
                    >
                      {m.name}
                    </li>
                  ))}
                  {members.length === 0 ? (
                    <li className="text-sm text-magenta/50">No members assigned yet</li>
                  ) : null}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await fetch("/api/host/event", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "set_phase", phase: "briefing" }),
              });
              refresh();
            }}
          >
            Set phase: Briefing
          </button>
          <a href="/host/teams" className="btn btn-secondary">
            Show QR codes
          </a>
          <a href="/host/play" className="btn btn-secondary">
            Start play
          </a>
        </div>
      </main>
    </div>
  );
}
