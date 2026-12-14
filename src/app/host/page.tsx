"use client";

import Link from "next/link";
import { RoundSettingsCard } from "@/components/round-settings-card";
import { ErrorBanner, HostNav, LoadingScreen } from "@/components/ui";
import { PHASE_LABELS, PHASE_ORDER } from "@/lib/constants";
import { usePartySnapshot } from "@/lib/use-party";
import type { EventPhase } from "@/lib/types";

async function postEvent(body: Record<string, unknown>) {
  const res = await fetch("/api/host/event", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Request failed");
  }
}

export default function HostDashboardPage() {
  const { snapshot, error, loading, refresh } = usePartySnapshot();

  if (loading && !snapshot) return <LoadingScreen />;
  if (error && !snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    );
  }
  if (!snapshot) return null;

  const { event, teams, guests, bottles } = snapshot;
  const checkedIn = bottles.length;
  const claimed = teams.filter((t) => t.claimed_by).length;

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="dashboard" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="animate-rise">
          <p className="text-xs uppercase tracking-[0.25em] text-magenta/70">
            Tonight&apos;s control room
          </p>
          <h2 className="font-display text-4xl text-magenta sm:text-5xl">
            {PHASE_LABELS[event.phase]}
          </h2>
          <p className="mt-2 text-magenta/70">
            Advance the evening when you&apos;re ready. Teams only see what the
            current phase unlocks.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Guests" value={String(guests.length)} />
          <Stat label="Bottles in" value={`${checkedIn}/${guests.length || "—"}`} />
          <Stat label="Teams claimed" value={`${claimed}/5`} />
        </div>

        <section className="surface rounded-3xl p-6 text-ink">
          <h3 className="font-display text-2xl text-magenta">Phase</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            {PHASE_ORDER.map((phase) => (
              <button
                key={phase}
                type="button"
                className={`rounded-full px-3 py-1.5 text-sm ${
                  event.phase === phase
                    ? "bg-magenta text-white"
                    : "bg-pink/30 text-magenta"
                }`}
                onClick={async () => {
                  await postEvent({ action: "set_phase", phase });
                  refresh();
                }}
              >
                {PHASE_LABELS[phase]}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-dark"
              disabled={event.phase === "ceremony"}
              onClick={async () => {
                await postEvent({
                  action: "next_phase",
                  current: event.phase as EventPhase,
                });
                refresh();
              }}
            >
              Advance to next phase
            </button>
            <Link href="/host/play" className="btn btn-ghost">
              Open play controls
            </Link>
            <Link href="/host/awards" className="btn btn-ghost">
              Awards ceremony
            </Link>
          </div>
        </section>

        <RoundSettingsCard
          key={JSON.stringify(snapshot.round_settings)}
          settings={snapshot.round_settings}
          locked={event.phase === "play" || event.phase === "ceremony"}
          onSaved={refresh}
        />

        <section className="grid gap-4 md:grid-cols-2">
          <QuickLink
            href="/host/guests"
            title="Guests & teams"
            body="Add names and secretly assign the five teams."
          />
          <QuickLink
            href="/host/check-in"
            title="Bottle check-in"
            body="Record price, assign a random number, bag the bottle."
          />
          <QuickLink
            href="/host/briefing"
            title="Team reveal"
            body="Big-screen briefing with who’s on each team."
          />
          <QuickLink
            href="/host/teams"
            title="Team QR codes"
            body="Leads scan, pick a team name, and claim their phone."
          />
          <QuickLink
            href="/host/awards"
            title="Awards ceremony"
            body="Full-screen reveals — no PowerPoint needed."
          />
        </section>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-magenta/15 bg-white/90 px-5 py-4">
      <p className="text-xs uppercase tracking-[0.2em] text-magenta/70">{label}</p>
      <p className="mt-2 font-display text-4xl text-magenta">{value}</p>
    </div>
  );
}

function QuickLink({
  href,
  title,
  body,
}: {
  href: string;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-2xl border border-magenta/15 bg-white/90 p-5 transition hover:bg-white"
    >
      <h3 className="font-display text-2xl text-magenta">{title}</h3>
      <p className="mt-2 text-sm text-magenta/70">{body}</p>
    </Link>
  );
}
