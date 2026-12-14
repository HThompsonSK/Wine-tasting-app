"use client";

import { useMemo, useState } from "react";
import { ErrorBanner, LoadingScreen } from "@/components/ui";
import { computeAwards, formatPounds } from "@/lib/scoring";
import type { AwardResult, BottleAwardResult } from "@/lib/scoring";
import { usePartySnapshot } from "@/lib/use-party";

const TITLES: Record<AwardResult["kind"], string> = {
  cheapest: "The Cheapest Wine",
  lowest_rated: "The Lowest Rated Wine",
  losing_team: "The Losing Team",
  winning_team: "The Winning Team",
  top_rated: "The Top Rated Wine",
};

export default function HostAwardsPage() {
  const { snapshot, error, loading } = usePartySnapshot(2000);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const awards = useMemo(() => {
    if (!snapshot) return [];
    return computeAwards(
      snapshot.teams,
      snapshot.guests,
      snapshot.bottles,
      snapshot.votes,
    );
  }, [snapshot]);

  if (loading && !snapshot) return <LoadingScreen label="Preparing the ceremony…" />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  if (awards.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-magenta">
        <h1 className="font-display text-5xl">Awards ceremony</h1>
        <p className="text-magenta/70">Check in some bottles before the reveal.</p>
        <a href="/host" className="btn btn-secondary">
          Back to host
        </a>
      </div>
    );
  }

  const award = awards[Math.min(index, awards.length - 1)];
  const isLast = index >= awards.length - 1;

  function next() {
    if (!revealed) {
      setRevealed(true);
      return;
    }
    if (!isLast) {
      setIndex((i) => i + 1);
      setRevealed(false);
    }
  }

  function prev() {
    if (revealed) {
      setRevealed(false);
      return;
    }
    if (index > 0) {
      setIndex((i) => i - 1);
      setRevealed(true);
    }
  }

  return (
    <div
      className="relative flex min-h-screen cursor-pointer flex-col justify-between px-4 py-6 text-magenta sm:px-10 sm:py-8"
      onClick={next}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === " ") {
          e.preventDefault();
          next();
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          prev();
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div
        className="checker-accent pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/55 via-white/25 to-white/55"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-start justify-between gap-4">
        <div className="rounded-full border-[3px] border-magenta bg-white px-4 py-2">
          <p className="text-xs font-extrabold uppercase tracking-[0.3em] text-magenta">
            Maddie is Thirtyy
          </p>
          <p className="mt-1 text-sm text-magenta/60">
            Award {index + 1} of {awards.length} · click to reveal
          </p>
        </div>
        <a
          href="/host"
          className="pointer-events-auto btn btn-secondary text-sm"
          onClick={(e) => e.stopPropagation()}
        >
          Exit
        </a>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center">
        <div className="wavy-panel w-full px-6 py-12 text-center sm:px-12 sm:py-16">
          <p className="animate-rise text-xs font-extrabold uppercase tracking-[0.35em] text-magenta/70">
            Presenting
          </p>
          <h1 className="animate-rise mt-4 font-display text-5xl leading-tight text-magenta sm:text-7xl">
            {TITLES[award.kind]}
          </h1>

          <div className="mt-10 min-h-[10rem]">
            {!revealed ? (
              <p className="animate-rise text-lg text-magenta/60">
                Tap anywhere to reveal
              </p>
            ) : (
              <AwardReveal award={award} />
            )}
          </div>
        </div>
      </div>

      <footer className="relative z-10 flex items-center justify-between rounded-full border-[3px] border-magenta bg-white px-4 py-2 text-sm text-magenta/60">
        <button
          type="button"
          className="pointer-events-auto font-bold underline"
          onClick={(e) => {
            e.stopPropagation();
            prev();
          }}
        >
          Back
        </button>
        <span className="font-bold">
          {isLast && revealed ? "Ceremony complete" : "Next →"}
        </span>
      </footer>
    </div>
  );
}

function AwardReveal({ award }: { award: AwardResult }) {
  if (award.kind === "losing_team" || award.kind === "winning_team") {
    return (
      <div className="animate-reveal">
        <p className="font-display text-6xl text-magenta sm:text-7xl">
          {award.team.name}
        </p>
        <p className="mt-4 text-xl text-magenta/75">
          Team score: {award.score} points
        </p>
      </div>
    );
  }

  const bottleAward = award as BottleAwardResult;

  return (
    <div className="animate-reveal">
      <p className="font-display text-7xl text-magenta sm:text-8xl">
        #{bottleAward.bottle.number}
      </p>
      <p className="mt-4 text-2xl text-magenta">
        {bottleAward.guest?.name ?? "Mystery bringer"}
        {bottleAward.team ? ` · ${bottleAward.team.name}` : ""}
      </p>
      <p className="mt-3 text-lg text-magenta/70">
        {bottleAward.kind === "cheapest"
          ? formatPounds(bottleAward.price_pence)
          : `${bottleAward.score} points`}
        {bottleAward.kind !== "cheapest"
          ? ` · ${formatPounds(bottleAward.price_pence)}`
          : ` · ${bottleAward.score} pts`}
      </p>
    </div>
  );
}
