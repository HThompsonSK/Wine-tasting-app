"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { playChime, vibrateTimeUp } from "@/lib/alerts";
import { roundStatus, type RoundStatus } from "@/lib/game/rounds";


export interface RoundClock {
  /** Milliseconds left, or null when no timer has been started. */
  ms: number | null;
  status: RoundStatus;
}

/**
 * Live countdown for the current round. `clockOffsetMs` is server time minus
 * device time (from usePartySnapshot), so phones with a wrong clock still agree.
 */
export function useRoundClock(
  endsAt: string | null | undefined,
  remainingMs: number | null | undefined,
  clockOffsetMs = 0,
): RoundClock {
  const [clock, setClock] = useState<RoundClock>({ ms: null, status: "ready" });

  useEffect(() => {
    const tick = () => {
      const now = Date.now() + clockOffsetMs;
      const status = roundStatus(
        { timer_ends_at: endsAt ?? null, timer_remaining_ms: remainingMs ?? null },
        now,
      );
      let ms: number | null = null;
      if (endsAt) ms = Math.max(0, new Date(endsAt).getTime() - now);
      else if (remainingMs != null) ms = remainingMs;
      setClock((prev) =>
        prev.ms === ms && prev.status === status ? prev : { ms, status },
      );
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endsAt, remainingMs, clockOffsetMs]);

  return clock;
}

/**
 * Chime + vibrate once when a round this device watched running hits zero.
 * Opening a page after time is already up stays silent.
 */
export function useTimeUpAlert(
  status: RoundStatus,
  timerKey: string | null | undefined,
  enabled = true,
) {
  const last = useRef<{ key: string | null | undefined; status: RoundStatus } | null>(
    null,
  );
  useEffect(() => {
    const prev = last.current;
    last.current = { key: timerKey, status };
    if (!enabled || !prev) return;
    if (prev.key === timerKey && prev.status === "running" && status === "time_up") {
      playChime();
      vibrateTimeUp();
    }
  }, [status, timerKey, enabled]);
}

export function formatTimer(
  ms: number | null,
  fallbackMs = 10 * 60 * 1000,
): string {
  const value = ms == null ? fallbackMs : ms;
  const total = Math.ceil(value / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function RoundTimer({
  clock,
  fallbackMs,
  large = false,
}: {
  clock: RoundClock;
  fallbackMs?: number;
  large?: boolean;
}) {
  const timeUp = clock.status === "time_up";
  const label = timeUp ? "Time’s up!" : formatTimer(clock.ms, fallbackMs);

  return (
    <div
      role="timer"
      aria-live={timeUp ? "assertive" : "off"}
      className={`inline-flex items-center justify-center rounded-full border-[3px] px-5 py-2 ${
        timeUp
          ? "time-up-flash border-danger bg-danger text-white"
          : "timer-pulse border-magenta bg-lime text-magenta"
      } ${large ? "min-w-[9rem] font-display text-4xl" : "font-display text-2xl"} ${
        clock.status === "running" || timeUp ? "" : "opacity-80"
      }`}
    >
      {label}
    </div>
  );
}

export function BrandMark({
  subtitle,
  light = false,
}: {
  subtitle?: string;
  light?: boolean;
}) {
  return (
    <div className="animate-rise">
      <p
        className={`text-xs font-extrabold uppercase tracking-[0.28em] ${
          light ? "text-magenta/80" : "text-magenta/70"
        }`}
      >
        Join us for
      </p>
      <h1
        className={`font-display text-5xl leading-none sm:text-6xl ${
          light ? "text-magenta" : "text-magenta"
        }`}
      >
        Maddie is Thirtyy
      </h1>
      <p
        className={`mt-2 text-sm font-bold uppercase tracking-[0.18em] ${
          light ? "text-magenta/75" : "text-magenta/70"
        }`}
      >
        Saturday 8 August · From 6 PM
      </p>
      {subtitle ? (
        <p className={`mt-3 max-w-md text-base ${light ? "text-magenta/80" : "text-muted"}`}>
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

export function HostNav({ active }: { active?: string }) {
  const links = [
    { href: "/host", label: "Dashboard", key: "dashboard" },
    { href: "/host/guests", label: "Guests", key: "guests" },
    { href: "/host/check-in", label: "Check-in", key: "check-in" },
    { href: "/host/briefing", label: "Briefing", key: "briefing" },
    { href: "/host/teams", label: "Team QRs", key: "teams" },
    { href: "/host/play", label: "Play", key: "play" },
    { href: "/host/scores", label: "Scores", key: "scores" },
    { href: "/host/awards", label: "Awards", key: "awards" },
  ];

  return (
    <header className="border-b-[4px] border-magenta bg-white/95 backdrop-blur-md">
      <div className="checker-strip" aria-hidden="true" />
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <Link href="/host" className="font-display text-2xl text-magenta">
            Host · Maddie is Thirtyy
          </Link>
          <form
            action="/api/host/logout"
            method="post"
            onSubmit={async (e) => {
              e.preventDefault();
              await fetch("/api/host/logout", { method: "POST" });
              window.location.href = "/host/login";
            }}
          >
            <button type="submit" className="btn btn-secondary text-sm">
              Log out
            </button>
          </form>
        </div>
        <nav className="flex flex-wrap gap-2">
          {links.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              className={`chip transition ${
                active === link.key
                  ? "border-[3px] border-magenta bg-lime text-magenta"
                  : "border-[3px] border-transparent bg-pink/35 text-magenta hover:bg-orange/40"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function LoadingScreen({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center font-bold text-magenta">
      {label}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border-[3px] border-danger bg-white px-4 py-3 text-sm font-bold text-danger">
      {message}
    </div>
  );
}
