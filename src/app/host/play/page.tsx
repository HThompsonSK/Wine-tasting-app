"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ErrorBanner,
  HostNav,
  LoadingScreen,
  RoundTimer,
  useRoundClock,
  useTimeUpAlert,
} from "@/components/ui";
import { isAudioUnlocked, unlockAudio } from "@/lib/alerts";
import { formatTimerLabel } from "@/lib/constants";
import {
  AUTO_ADVANCE_GRACE_MS,
  formatDuration,
  getRound,
  totalDurationMs,
  type RoundDef,
} from "@/lib/game/rounds";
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

function describeRounds(rounds: RoundDef[]): string {
  const tasting = rounds.filter((r) => r.kind === "tasting");
  const cocktail = rounds.find((r) => r.kind === "cocktail");
  const tastingLen = tasting[0] ? formatDuration(tasting[0].durationMs) : "";
  let text = `${tasting.length} tasting round${tasting.length === 1 ? "" : "s"} of ${tastingLen}`;
  if (cocktail) {
    const before = rounds[cocktail.id - 2];
    text += ` with a ${formatDuration(cocktail.durationMs)} cocktail round after ${before?.label ?? "the first round"}`;
  }
  return `${text}. Total ${formatDuration(totalDurationMs(rounds))}.`;
}

export default function HostPlayPage() {
  const router = useRouter();
  const { snapshot, error, loading, refresh, clockOffsetMs } =
    usePartySnapshot(1000);
  const [soundOn, setSoundOn] = useState(false);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const event = snapshot?.event;
  const clock = useRoundClock(
    event?.timer_ends_at,
    event?.timer_remaining_ms,
    clockOffsetMs,
  );
  useTimeUpAlert(clock.status, event?.timer_ends_at, event?.phase === "play");

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot || !event) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  const { teams, rounds, round_settings: settings } = snapshot;
  const round = event.current_round || 1;
  const roundDef = getRound(rounds, round);
  const nextRound = rounds.find((r) => r.id === round + 1) ?? null;
  const timerLabel = formatTimerLabel(roundDef.durationMs);
  const timeUp = clock.status === "time_up" && event.phase === "play";
  const showTimeUp = timeUp && dismissedFor !== event.timer_ends_at;
  const autoAdvance = settings.onTimeUp === "auto_advance" && nextRound;

  const run = async (fn: () => Promise<void>) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Something went wrong");
    }
    refresh();
  };

  const enableSound = () => {
    setSoundOn(unlockAudio() && isAudioUnlocked());
  };

  const startRound = (id: number) =>
    run(async () => {
      enableSound();
      if (event.phase !== "play") {
        await postEvent({ action: "set_phase", phase: "play" });
      }
      await postEvent({ action: "set_round", round: id });
      await postEvent({ action: "start_timer" });
    });

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="play" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-4xl">Play · {roundDef.label}</h2>
            <p className="mt-2 text-magenta/70">{describeRounds(rounds)}</p>
            <p className="mt-1 text-sm text-magenta/60">
              At zero:{" "}
              {settings.onTimeUp === "auto_advance"
                ? "the next round starts automatically."
                : "the timer stops and waits for you."}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <RoundTimer large clock={clock} fallbackMs={roundDef.durationMs} />
            <button
              type="button"
              className="text-sm text-magenta underline underline-offset-2"
              onClick={enableSound}
            >
              {soundOn ? "🔔 Chime on" : "🔕 Tap to turn on the chime"}
            </button>
          </div>
        </div>

        {actionError ? <ErrorBanner message={actionError} /> : null}

        <div className="flex flex-wrap gap-2">
          {rounds.map((r) => (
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
              onClick={() =>
                run(() => postEvent({ action: "set_round", round: r.id }))
              }
            >
              {r.label} · {formatDuration(r.durationMs)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              run(async () => {
                enableSound();
                if (event.phase !== "play") {
                  await postEvent({ action: "set_phase", phase: "play" });
                }
                if (clock.status === "paused") {
                  await postEvent({
                    action: "resume_timer",
                    remainingMs: event.timer_remaining_ms,
                  });
                } else {
                  await postEvent({ action: "start_timer" });
                }
              })
            }
          >
            {clock.status === "running" || clock.status === "time_up"
              ? `Restart ${timerLabel}`
              : clock.status === "paused"
                ? "Resume"
                : `Start ${timerLabel}`}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={clock.status !== "running"}
            onClick={() =>
              run(() =>
                postEvent({ action: "pause_timer", endsAt: event.timer_ends_at }),
              )
            }
          >
            Pause
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={clock.status === "ready"}
            onClick={() =>
              run(() => postEvent({ action: "add_time", extraMs: 60_000 }))
            }
          >
            +1 min
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => run(() => postEvent({ action: "reset_timer" }))}
          >
            Reset timer
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!nextRound}
            onClick={() =>
              run(async () => {
                if (!nextRound) return;
                await postEvent({ action: "set_round", round: nextRound.id });
              })
            }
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

      {showTimeUp ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="time-up-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-magenta/90 p-6"
        >
          <div className="w-full max-w-xl rounded-3xl bg-white p-8 text-center text-magenta shadow-2xl">
            <p
              id="time-up-title"
              className="time-up-flash font-display text-6xl text-danger"
            >
              Time&apos;s up!
            </p>
            <p className="mt-3 text-lg">{roundDef.label} is over.</p>
            {autoAdvance ? (
              <p className="mt-2 text-sm text-magenta/70">
                {nextRound.label} starts automatically in about{" "}
                {Math.round(AUTO_ADVANCE_GRACE_MS / 1000)} seconds.
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {nextRound ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => startRound(nextRound.id)}
                >
                  Start {nextRound.label} · {formatDuration(nextRound.durationMs)}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    run(async () => {
                      await postEvent({ action: "set_phase", phase: "ceremony" });
                      router.push("/host/awards");
                    })
                  }
                >
                  Go to the awards
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  run(() => postEvent({ action: "add_time", extraMs: 60_000 }))
                }
              >
                +1 min
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDismissedFor(event.timer_ends_at)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
