"use client";

import { FormEvent, useState } from "react";
import { ErrorBanner, HostNav, LoadingScreen } from "@/components/ui";
import { defaultTeamName } from "@/lib/constants";
import { usePartySnapshot } from "@/lib/use-party";

async function postGuest(body: Record<string, unknown>) {
  const res = await fetch("/api/host/guests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Request failed");
  }
}

function teamLabel(sortOrder: number, customName: string) {
  const slot = defaultTeamName(sortOrder);
  return customName && customName !== slot ? `${slot} · ${customName}` : slot;
}

export default function HostGuestsPage() {
  const { snapshot, error, loading, refresh } = usePartySnapshot();
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await postGuest({
        action: "create",
        name,
        teamId: teamId || null,
      });
      setName("");
      await refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="guests" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div>
          <h2 className="font-display text-4xl">Guests & teams</h2>
          <p className="mt-2 text-magenta/70">
            Assign people to Team 1–5 — guests won&apos;t see them until
            briefing. Custom names appear after a lead claims the QR.
          </p>
        </div>

        <form
          onSubmit={onAdd}
          className="surface grid gap-3 rounded-3xl p-5 text-ink md:grid-cols-[1fr_1fr_auto]"
        >
          <input
            className="field"
            placeholder="Guest name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <select
            className="field"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
          >
            <option value="">No team yet</option>
            {snapshot.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {teamLabel(t.sort_order, t.name)}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-dark" disabled={busy}>
            Add guest
          </button>
        </form>

        {message ? <ErrorBanner message={message} /> : null}

        <div className="overflow-hidden rounded-3xl border border-magenta/15">
          <table className="w-full text-left text-sm">
            <thead className="bg-magenta text-white">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Team</th>
                <th className="px-4 py-3 font-medium">Bottle</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {snapshot.guests.map((guest) => {
                const bottle = snapshot.bottles.find(
                  (b) => b.guest_id === guest.id,
                );
                return (
                  <tr key={guest.id} className="border-t border-magenta/15 bg-white/90">
                    <td className="px-4 py-3">{guest.name}</td>
                    <td className="px-4 py-3">
                      <select
                        className="field py-2"
                        value={guest.team_id ?? ""}
                        onChange={async (e) => {
                          await postGuest({
                            action: "update",
                            id: guest.id,
                            teamId: e.target.value || null,
                          });
                          refresh();
                        }}
                      >
                        <option value="">Unassigned</option>
                        {snapshot.teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {teamLabel(t.sort_order, t.name)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-magenta/70">
                      {bottle ? `#${bottle.number}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="text-sm text-magenta underline"
                        onClick={async () => {
                          if (!confirm(`Remove ${guest.name}?`)) return;
                          await postGuest({ action: "delete", id: guest.id });
                          refresh();
                        }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
              {snapshot.guests.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-magenta/60">
                    No guests yet — add people as RSVPs come in.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 sm:grid-cols-5">
          {snapshot.teams.map((team) => {
            const count = snapshot.guests.filter((g) => g.team_id === team.id).length;
            return (
              <div
                key={team.id}
                className="rounded-2xl border border-magenta/15 bg-white/90 px-4 py-3"
              >
                <p className="font-display text-xl">
                  {defaultTeamName(team.sort_order)}
                </p>
                {team.name !== defaultTeamName(team.sort_order) ? (
                  <p className="text-sm text-magenta/70">{team.name}</p>
                ) : null}
                <p className="text-sm text-magenta/65">{count} guests</p>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
