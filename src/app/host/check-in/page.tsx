"use client";

import { FormEvent, useMemo, useState } from "react";
import { ErrorBanner, HostNav, LoadingScreen } from "@/components/ui";
import { formatPounds } from "@/lib/scoring";
import { MAX_BOTTLE_PRICE_POUNDS } from "@/lib/constants";
import { usePartySnapshot } from "@/lib/use-party";

export default function HostCheckInPage() {
  const { snapshot, error, loading, refresh } = usePartySnapshot();
  const [guestId, setGuestId] = useState("");
  const [price, setPrice] = useState("");
  const [force, setForce] = useState(false);
  const [lastNumber, setLastNumber] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pendingGuests = useMemo(() => {
    if (!snapshot) return [];
    const checked = new Set(snapshot.bottles.map((b) => b.guest_id));
    return snapshot.guests.filter((g) => !checked.has(g.id));
  }, [snapshot]);

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/host/bottles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "check_in",
          guestId,
          pricePounds: Number(price),
          force,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 422) setForce(true);
        throw new Error(data.error || "Check-in failed");
      }
      setLastNumber(data.bottle.number);
      setGuestId("");
      setPrice("");
      setForce(false);
      await refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="check-in" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div>
          <h2 className="font-display text-4xl">Bottle check-in</h2>
          <p className="mt-2 text-magenta/70">
            Ask the price, bag the bottle, stick on the number the app gives you.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <form
            onSubmit={onSubmit}
            className="surface space-y-4 rounded-3xl p-6 text-ink"
          >
            <label className="block text-sm text-muted">
              Guest
              <select
                className="field mt-2"
                value={guestId}
                onChange={(e) => setGuestId(e.target.value)}
                required
              >
                <option value="">Select guest…</option>
                {pendingGuests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm text-muted">
              Price (£)
              <input
                className="field mt-2"
                type="number"
                min="0"
                step="0.01"
                max={force ? undefined : MAX_BOTTLE_PRICE_POUNDS}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
              />
            </label>
            {force ? (
              <p className="text-sm text-rose">
                Over £{MAX_BOTTLE_PRICE_POUNDS} — submit again to allow.
              </p>
            ) : (
              <p className="text-sm text-muted">Soft limit £{MAX_BOTTLE_PRICE_POUNDS}.</p>
            )}
            {message ? <p className="text-sm text-danger">{message}</p> : null}
            <button type="submit" className="btn btn-dark" disabled={busy}>
              {busy ? "Saving…" : "Assign bottle number"}
            </button>
          </form>

          <div className="wavy-panel flex flex-col items-center justify-center p-8 text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.25em] text-magenta/70">
              Bag label
            </p>
            <p className="mt-4 font-display text-[7rem] leading-none text-magenta">
              {lastNumber ?? "—"}
            </p>
            <p className="mt-4 text-magenta/70">
              {lastNumber
                ? "Write this number on the bag"
                : "Number appears here after check-in"}
            </p>
          </div>
        </div>

        <section className="overflow-hidden rounded-3xl border border-magenta/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-magenta text-white">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Guest</th>
                <th className="px-4 py-3">Price</th>
              </tr>
            </thead>
            <tbody>
              {[...snapshot.bottles]
                .sort((a, b) => a.number - b.number)
                .map((b) => (
                  <tr key={b.id} className="border-t border-magenta/15 bg-white/90">
                    <td className="px-4 py-3 font-display text-xl">{b.number}</td>
                    <td className="px-4 py-3">{b.guest?.name ?? "—"}</td>
                    <td className="px-4 py-3">{formatPounds(b.price_pence)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
