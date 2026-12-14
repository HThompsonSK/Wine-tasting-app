"use client";

import { FormEvent, useState } from "react";
import { ErrorBanner } from "@/components/ui";
import {
  buildRounds,
  formatDuration,
  ROUND_LIMITS,
  totalDurationMs,
  validateRoundSettings,
  type RoundSettings,
} from "@/lib/game/rounds";

/**
 * Host form for round length, number of rounds, the optional cocktail round
 * and what happens at zero. Locked once play has started so rounds in
 * progress can't be renumbered.
 */
export function RoundSettingsCard({
  settings,
  locked,
  onSaved,
}: {
  settings: RoundSettings;
  locked: boolean;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<RoundSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const check = validateRoundSettings(draft);
  const preview = check.ok ? buildRounds(check.settings) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const set = <K extends keyof RoundSettings>(key: K, value: RoundSettings[K]) => {
    setSaved(false);
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const num = (value: string) => (value === "" ? Number.NaN : Number(value));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!check.ok) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/host/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_round_settings", settings: check.settings }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save");
      setSaved(true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="surface rounded-3xl p-6 text-ink">
      <h3 className="font-display text-2xl text-magenta">Rounds &amp; timer</h3>
      <p className="mt-1 text-sm text-muted">
        {locked
          ? "Locked while play is running. Move back to an earlier phase to change it."
          : "Choose how long each tasting lasts and whether there’s a cocktail round."}
      </p>

      <form onSubmit={save} className="mt-5 space-y-5">
        <fieldset disabled={locked || saving} className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-magenta/80">
            Tasting rounds
            <input
              type="number"
              className="field mt-2"
              min={ROUND_LIMITS.tastingRounds.min}
              max={ROUND_LIMITS.tastingRounds.max}
              value={Number.isNaN(draft.tastingRounds) ? "" : draft.tastingRounds}
              onChange={(e) => set("tastingRounds", num(e.target.value))}
            />
          </label>
          <label className="block text-sm text-magenta/80">
            Minutes per tasting round
            <input
              type="number"
              className="field mt-2"
              min={ROUND_LIMITS.minutes.min}
              max={ROUND_LIMITS.minutes.max}
              value={Number.isNaN(draft.tastingMinutes) ? "" : draft.tastingMinutes}
              onChange={(e) => set("tastingMinutes", num(e.target.value))}
            />
          </label>

          <label className="flex items-center gap-3 text-sm text-magenta/80 sm:col-span-2">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[var(--magenta)]"
              checked={draft.cocktailEnabled}
              disabled={draft.tastingRounds < 2}
              onChange={(e) => set("cocktailEnabled", e.target.checked)}
            />
            Include a cocktail round
            {draft.tastingRounds < 2 ? (
              <span className="text-muted">(needs at least 2 tasting rounds)</span>
            ) : null}
          </label>

          {draft.cocktailEnabled && draft.tastingRounds >= 2 ? (
            <>
              <label className="block text-sm text-magenta/80">
                Cocktail round minutes
                <input
                  type="number"
                  className="field mt-2"
                  min={ROUND_LIMITS.minutes.min}
                  max={ROUND_LIMITS.minutes.max}
                  value={Number.isNaN(draft.cocktailMinutes) ? "" : draft.cocktailMinutes}
                  onChange={(e) => set("cocktailMinutes", num(e.target.value))}
                />
              </label>
              <label className="block text-sm text-magenta/80">
                Cocktail round comes after
                <select
                  className="field mt-2"
                  value={draft.cocktailAfterRound}
                  onChange={(e) => set("cocktailAfterRound", Number(e.target.value))}
                >
                  {Array.from(
                    { length: Math.max(0, (draft.tastingRounds || 0) - 1) },
                    (_, i) => i + 1,
                  ).map((n) => (
                    <option key={n} value={n}>
                      Round {n}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}

          <label className="block text-sm text-magenta/80 sm:col-span-2">
            When the timer hits zero
            <select
              className="field mt-2"
              value={draft.onTimeUp}
              onChange={(e) =>
                set("onTimeUp", e.target.value as RoundSettings["onTimeUp"])
              }
            >
              <option value="wait">Show “Time’s up” and wait for me</option>
              <option value="auto_advance">
                Show “Time’s up”, then start the next round automatically
              </option>
            </select>
          </label>
        </fieldset>

        {check.ok ? (
          <div className="rounded-2xl bg-pink/20 p-4 text-sm text-magenta">
            <p className="flex flex-wrap gap-x-2 gap-y-1">
              {preview.map((r, i) => (
                <span key={r.id}>
                  {i > 0 ? "→ " : ""}
                  {r.kind === "cocktail" ? "🍸 " : ""}
                  {r.label} · {formatDuration(r.durationMs)}
                </span>
              ))}
            </p>
            <p className="mt-2 font-semibold">
              Total {formatDuration(totalDurationMs(preview))}
            </p>
          </div>
        ) : (
          <ErrorBanner message={check.error} />
        )}

        {error ? <ErrorBanner message={error} /> : null}

        {!locked ? (
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="btn btn-dark"
              disabled={!check.ok || !dirty || saving}
            >
              {saving ? "Saving…" : "Save rounds"}
            </button>
            {saved && !dirty ? (
              <span className="text-sm text-success">Saved</span>
            ) : null}
          </div>
        ) : null}
      </form>
    </section>
  );
}
