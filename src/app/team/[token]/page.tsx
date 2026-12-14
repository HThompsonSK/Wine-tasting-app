"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  BrandMark,
  ErrorBanner,
  LoadingScreen,
  RoundTimer,
  useRoundClock,
  useTimeUpAlert,
} from "@/components/ui";
import { unlockAudio } from "@/lib/alerts";
import { AWARD_DEFS, defaultTeamName } from "@/lib/constants";
import { formatDuration, getRound } from "@/lib/game/rounds";
import {
  teamHasScoredBottle,
  votesForBottleByTeam,
} from "@/lib/scoring";
import type { VoteCategory } from "@/lib/types";
import { usePartySnapshot } from "@/lib/use-party";

export default function TeamPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { snapshot, error, loading, refresh, clockOffsetMs } =
    usePartySnapshot(1200);
  const [alertsOn, setAlertsOn] = useState(false);
  const clock = useRoundClock(
    snapshot?.event.timer_ends_at,
    snapshot?.event.timer_remaining_ms,
    clockOffsetMs,
  );
  useTimeUpAlert(
    clock.status,
    snapshot?.event.timer_ends_at,
    snapshot?.event.phase === "play",
  );
  const [leadName, setLeadName] = useState("");
  const [teamNameDraft, setTeamNameDraft] = useState("");
  const [claimError, setClaimError] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedBottleId, setSelectedBottleId] = useState<string | null>(null);
  const [voteBusy, setVoteBusy] = useState(false);

  const team = useMemo(
    () => snapshot?.teams.find((t) => t.join_token === token) ?? null,
    [snapshot, token],
  );

  const isDefaultName = Boolean(
    team && team.name === defaultTeamName(team.sort_order),
  );

  useEffect(() => {
    if (!team?.claimed_by) return;
    setTeamNameDraft(isDefaultName ? "" : team.name);
    if (isDefaultName) setEditingName(true);
  }, [team?.id, team?.claimed_by, team?.name, isDefaultName]);

  const filteredBottles = useMemo(() => {
    if (!snapshot) return [];
    const q = query.trim();
    let list = [...snapshot.bottles].sort((a, b) => a.number - b.number);
    if (q) {
      list = list.filter((b) => String(b.number).includes(q));
    }
    return list;
  }, [snapshot, query]);

  const selectedBottle = snapshot?.bottles.find((b) => b.id === selectedBottleId);

  if (loading && !snapshot) return <LoadingScreen />;
  if (error && !snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    );
  }
  if (!snapshot) return null;

  if (!team) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="surface max-w-md rounded-3xl p-8 text-ink">
          <BrandMark subtitle="This team QR isn’t valid. Ask the host for the right code." />
        </div>
      </main>
    );
  }

  async function claim(e: FormEvent) {
    e.preventDefault();
    setClaiming(true);
    setClaimError(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "claim",
          token,
          name: leadName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not claim team");
      await refresh();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "Failed");
    } finally {
      setClaiming(false);
    }
  }

  async function rename(e: FormEvent) {
    e.preventDefault();
    setRenaming(true);
    setRenameError(null);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rename",
          token,
          teamName: teamNameDraft,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not rename team");
      setEditingName(false);
      await refresh();
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : "Failed");
    } finally {
      setRenaming(false);
    }
  }

  async function toggleVote(category: VoteCategory, enabled: boolean) {
    if (!selectedBottleId || !team) return;
    setVoteBusy(true);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "vote",
          token,
          bottleId: selectedBottleId,
          category,
          enabled,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Vote failed");
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Vote failed");
    } finally {
      setVoteBusy(false);
    }
  }

  if (!team.claimed_by) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <form
          onSubmit={claim}
          className="surface w-full max-w-md space-y-5 rounded-3xl p-8 text-ink"
        >
          <BrandMark
            subtitle={`You’re claiming ${team.name}. You’ll choose a custom name next.`}
          />
          <label className="block text-sm text-muted">
            Your name
            <input
              className="field mt-2"
              value={leadName}
              onChange={(e) => setLeadName(e.target.value)}
              required
              autoFocus
            />
          </label>
          {claimError ? <p className="text-sm text-danger">{claimError}</p> : null}
          <button type="submit" className="btn btn-dark w-full" disabled={claiming}>
            {claiming ? "Claiming…" : `Claim ${team.name}`}
          </button>
        </form>
      </main>
    );
  }

  const round = snapshot.event.current_round || 1;
  const roundDef = getRound(snapshot.rounds, round);
  const hasNextRound = snapshot.rounds.some((r) => r.id === round + 1);
  const autoAdvance =
    snapshot.round_settings.onTimeUp === "auto_advance" && hasNextRound;
  const phase = snapshot.event.phase;
  const canVote = phase === "play" || phase === "ceremony";
  const selectedVotes = selectedBottle
    ? votesForBottleByTeam(snapshot.votes, team.id, selectedBottle.id)
    : new Set<VoteCategory>();

  return (
    <main className="mx-auto min-h-screen max-w-lg px-4 py-6 text-magenta">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-[0.25em] text-magenta/70">
            Maddie is Thirtyy
          </p>
          {editingName ? (
            <form onSubmit={rename} className="mt-2 space-y-3">
              <label className="block text-sm text-magenta/70">
                Team name
                <input
                  className="field mt-2 text-ink"
                  value={teamNameDraft}
                  onChange={(e) => setTeamNameDraft(e.target.value)}
                  placeholder="e.g. The Corkscrew Crew"
                  maxLength={40}
                  required
                  autoFocus
                />
              </label>
              {renameError ? (
                <p className="text-sm text-danger">{renameError}</p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={renaming}
                >
                  {renaming ? "Saving…" : "Save name"}
                </button>
                {!isDefaultName ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setEditingName(false);
                      setTeamNameDraft(team.name);
                      setRenameError(null);
                    }}
                  >
                    Cancel
                  </button>
                ) : null}
              </div>
            </form>
          ) : (
            <>
              <h1 className="font-display text-4xl">{team.name}</h1>
              <p className="text-sm text-magenta/65">Lead: {team.claimed_by}</p>
              <button
                type="button"
                className="mt-2 text-sm font-medium text-magenta underline underline-offset-2"
                onClick={() => {
                  setTeamNameDraft(team.name);
                  setEditingName(true);
                }}
              >
                Change team name
              </button>
            </>
          )}
        </div>
        {phase === "play" && !editingName ? (
          <RoundTimer clock={clock} fallbackMs={roundDef.durationMs} />
        ) : null}
      </header>

      {editingName && isDefaultName ? (
        <div className="mb-5 rounded-2xl border border-lime bg-white/95 px-4 py-3 text-sm text-magenta">
          Pick a team name — it will show on the big play screen.
        </div>
      ) : null}

      {phase === "play" && clock.status === "time_up" ? (
        <div
          role="alert"
          className="mb-5 rounded-2xl border-[3px] border-danger bg-white px-4 py-4 text-center"
        >
          <p className="time-up-flash font-display text-3xl text-danger">
            Time&apos;s up!
          </p>
          <p className="mt-1 text-sm text-magenta">
            {roundDef.label} is over.{" "}
            {autoAdvance
              ? "The next round starts in a few seconds."
              : hasNextRound
                ? "Wait for the host to start the next round."
                : "That was the last round. Awards are coming up!"}
          </p>
        </div>
      ) : phase === "play" ? (
        <div className="mb-5 rounded-2xl border border-lime bg-white/95 px-4 py-3">
          <p className="text-sm text-magenta">
            {roundDef.kind === "cocktail"
              ? `${roundDef.label} · ${formatDuration(roundDef.durationMs)} break. Keep scoring if you like`
              : `${roundDef.label} · keep tasting and scoring`}
          </p>
        </div>
      ) : (
        <div className="mb-5 rounded-2xl border border-magenta/15 bg-white/90 px-4 py-3 text-sm text-magenta/70">
          {phase === "briefing"
            ? "Wait for the host to start Round 1."
            : phase === "ceremony"
              ? "Voting locked for ceremony — scores are finalising."
              : "Scoring unlocks when play begins."}
        </div>
      )}

      {phase === "play" && !alertsOn ? (
        <button
          type="button"
          className="mb-5 w-full rounded-2xl border border-magenta/20 bg-white/90 px-4 py-3 text-sm font-medium text-magenta"
          onClick={() => setAlertsOn(unlockAudio())}
        >
          🔔 Tap to get a chime when time&apos;s up
        </button>
      ) : null}

      {!canVote || phase === "ceremony" ? null : (
        <>
          <label className="mb-3 block text-sm text-magenta/70">
            Search bottle number
            <input
              className="field mt-2 text-ink"
              inputMode="numeric"
              placeholder="e.g. 47"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <div className="mb-4 max-h-56 space-y-2 overflow-y-auto rounded-2xl border border-magenta/15 p-2">
            {filteredBottles.map((b) => {
              const scored = teamHasScoredBottle(snapshot.votes, team.id, b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBottleId(b.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left transition ${
                    selectedBottleId === b.id
                      ? "bg-lime text-magenta"
                      : "bg-white/90 hover:bg-white"
                  }`}
                >
                  <span className="font-display text-2xl">#{b.number}</span>
                  <span className="text-xs opacity-80">
                    {scored ? "Scored" : "Not scored"}
                  </span>
                </button>
              );
            })}
            {filteredBottles.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-magenta/60">
                No bottles match.
              </p>
            ) : null}
          </div>
        </>
      )}

      {selectedBottle && canVote && phase === "play" ? (
        <section className="surface rounded-3xl p-5 text-ink">
          <h2 className="font-display text-3xl text-magenta">
            Bottle #{selectedBottle.number}
          </h2>
          <p className="text-sm text-muted">Tap awards to toggle</p>

          <div className="mt-5 space-y-5">
            <AwardGroup
              title="Positive"
              tone="positive"
              selected={selectedVotes}
              disabled={voteBusy}
              onToggle={toggleVote}
            />
            <AwardGroup
              title="Negative"
              tone="negative"
              selected={selectedVotes}
              disabled={voteBusy}
              onToggle={toggleVote}
            />
          </div>
        </section>
      ) : null}
    </main>
  );
}

function AwardGroup({
  title,
  tone,
  selected,
  disabled,
  onToggle,
}: {
  title: string;
  tone: "positive" | "negative";
  selected: Set<VoteCategory>;
  disabled: boolean;
  onToggle: (category: VoteCategory, enabled: boolean) => void;
}) {
  const items = AWARD_DEFS.filter((a) => a.tone === tone);
  return (
    <div>
      <p className="text-xs uppercase tracking-[0.2em] text-muted">{title}</p>
      <div className="mt-2 space-y-2">
        {items.map((award) => {
          const on = selected.has(award.category);
          return (
            <button
              key={award.category}
              type="button"
              disabled={disabled}
              onClick={() => onToggle(award.category, !on)}
              className={`flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left transition ${
                on
                  ? tone === "positive"
                    ? "border-success/40 bg-success/15"
                    : "border-danger/40 bg-danger/10"
                  : "border-[var(--line)] bg-white/80"
              }`}
            >
              <span className="text-sm font-medium">{award.label}</span>
              <span
                className={`font-display text-lg ${
                  on
                    ? tone === "positive"
                      ? "text-success"
                      : "text-danger"
                    : "text-muted"
                }`}
                aria-hidden={!on}
              >
                {on ? "✓" : ""}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
