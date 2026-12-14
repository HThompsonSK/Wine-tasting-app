"use client";

import { HostNav, LoadingScreen, ErrorBanner, RoundTimer } from "@/components/ui";
import {
  formatTimerLabel,
  getRound,
  ROUNDS,
  TOTAL_ROUNDS,
} from "@/lib/constants";
import { usePartySnapshot } from "@/lib/use-party";

async function postEvent(body: Record<string, unknown>) {
  const res = await fetch("/api/host/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed");
  }
}

export default function HostPlayPage() {
  const { snapshot, error, loading, refresh } = usePartySnapshot(1000);

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  const { event, teams } = snapshot;
  const round = event.current_round || 1;
  const roundDef = getRound(round);
  const timerLabel = formatTimerLabel(roundDef.durationMs);

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="play" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-4xl">Play · {roundDef.label}</h2>
            <p className="mt-2 text-magenta/70">
              Five tasting rounds with a 15-minute cocktail break after Round 3.
              Team names update live as leads claim their QR.
            </p>
          </div>
          <RoundTimer
            large
            endsAt={event.timer_ends_at}
            remainingMs={event.timer_remaining_ms}
            fallbackMs={roundDef.durationMs}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {ROUNDS.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`rounded-full px-4 py-2 text-sm ${
                r.id === round
                  ? "bg-lime text-magenta"
                  : r.kind === "cocktail"
                    ? "border-[3px] border-magenta bg-pink/50 font-semibold text-magenta"
                    : "bg-white text-magenta"
              }`}
              onClick={async () => {
                await postEvent({ action: "set_round", round: r.id });
                refresh();
              }}
            >
              {r.label}
              {r.kind === "cocktail" ? " · 15 min" : ""}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              if (event.phase !== "play") {
                await postEvent({ action: "set_phase", phase: "play" });
              }
              const remaining = event.timer_remaining_ms;
              if (remaining && remaining > 0 && !event.timer_ends_at) {
                await postEvent({
                  action: "resume_timer",
                  remainingMs: remaining,
                });
              } else {
                await postEvent({
                  action: "start_timer",
                  durationMs: roundDef.durationMs,
                  round,
                });
              }
              refresh();
            }}
          >
            {event.timer_ends_at
              ? `Restart ${timerLabel}`
              : event.timer_remaining_ms
                ? "Resume"
                : `Start ${timerLabel}`}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!event.timer_ends_at}
            onClick={async () => {
              await postEvent({
                action: "pause_timer",
                endsAt: event.timer_ends_at,
              });
              refresh();
            }}
          >
            Pause
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              await postEvent({ action: "reset_timer" });
              refresh();
            }}
          >
            Reset timer
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={round >= TOTAL_ROUNDS}
            onClick={async () => {
              await postEvent({ action: "set_round", round: round + 1 });
              await postEvent({ action: "reset_timer" });
              refresh();
            }}
          >
            Next round
          </button>
        </div>

        <section className="grid gap-4 md:grid-cols-5">
          {teams.map((team) => (
            <div
              key={team.id}
              className="rounded-2xl border border-magenta/15 bg-white/90 p-5"
            >
              <p className="font-display text-3xl text-magenta">{team.name}</p>
            </div>
          ))}
        </section>

        {event.phase === "briefing" ? (
          <section className="surface rounded-3xl p-6 text-ink">
            <h3 className="font-display text-3xl text-magenta">
              Team reveal
            </h3>
            <p className="mt-2 text-muted">
              Show this on the big screen, then have leads scan their QR and pick
              a team name.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teams.map((team) => {
                const members = snapshot.guests.filter(
                  (g) => g.team_id === team.id,
                );
                return (
                  <div key={team.id} className="rounded-2xl bg-pink/30 p-4">
                    <p className="font-display text-2xl text-magenta">
                      {team.name}
                    </p>
                    <ul className="mt-2 space-y-1 text-sm">
                      {members.map((m) => (
                        <li key={m.id}>{m.name}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
