"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

function useCountdown(
  endsAt: string | null | undefined,
  remainingMs: number | null | undefined,
) {
  const [ms, setMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      if (endsAt) {
        setMs(Math.max(0, new Date(endsAt).getTime() - Date.now()));
      } else if (remainingMs != null) {
        setMs(remainingMs);
      } else {
        setMs(null);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endsAt, remainingMs]);

  return ms;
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
  endsAt,
  remainingMs,
  fallbackMs,
  large = false,
}: {
  endsAt?: string | null;
  remainingMs?: number | null;
  fallbackMs?: number;
  large?: boolean;
}) {
  const ms = useCountdown(endsAt, remainingMs);
  const active = Boolean(endsAt);
  const label = formatTimer(ms, fallbackMs);

  return (
    <div
      className={`timer-pulse inline-flex items-center justify-center rounded-full border-[3px] border-magenta bg-lime px-5 py-2 text-magenta ${
        large ? "min-w-[9rem] font-display text-4xl" : "font-display text-2xl"
      } ${active ? "" : "opacity-80"}`}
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
