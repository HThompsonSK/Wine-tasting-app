"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { ErrorBanner, HostNav, LoadingScreen } from "@/components/ui";
import { usePartySnapshot } from "@/lib/use-party";

const ORIGIN_OVERRIDE_KEY = "party-qr-origin";

function isLocalHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]"
  );
}

export default function HostTeamsPage() {
  const { snapshot, error, loading, refresh } = usePartySnapshot();
  const [origin, setOrigin] = useState("");
  const [usingLocalhost, setUsingLocalhost] = useState(false);
  const [editingOrigin, setEditingOrigin] = useState(false);
  const [draftOrigin, setDraftOrigin] = useState("");

  useEffect(() => {
    const pageOrigin = window.location.origin;
    const saved = localStorage.getItem(ORIGIN_OVERRIDE_KEY)?.replace(/\/$/, "");
    const local = isLocalHost(window.location.hostname);

    setUsingLocalhost(local && !saved);
    setOrigin(saved || pageOrigin);
    setDraftOrigin(saved || pageOrigin);
  }, []);

  function saveOrigin(next: string) {
    const cleaned = next.trim().replace(/\/$/, "");
    if (!cleaned) return;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("bad protocol");
      }
      localStorage.setItem(ORIGIN_OVERRIDE_KEY, cleaned);
      setOrigin(cleaned);
      setDraftOrigin(cleaned);
      setUsingLocalhost(isLocalHost(parsed.hostname));
      setEditingOrigin(false);
    } catch {
      alert("Enter a full URL like http://192.168.1.81:3000");
    }
  }

  if (loading && !snapshot) return <LoadingScreen />;
  if (!snapshot) {
    return (
      <div className="p-6">
        <ErrorBanner message={error || "Unable to load"} />
      </div>
    );
  }

  return (
    <div className="min-h-screen host-shell">
      <HostNav active="teams" />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-4xl">Team QR codes</h2>
            <p className="mt-2 text-magenta/70">
              One phone per team scans their code, claims it, then picks a team
              name.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              if (
                !confirm(
                  "Clear every phone claim and reset names to Team 1–5?",
                )
              ) {
                return;
              }
              await fetch("/api/host/bottles", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "reset_claims" }),
              });
              refresh();
            }}
          >
            Reset teams
          </button>
        </div>

        {usingLocalhost ? (
          <div className="surface rounded-3xl border border-magenta/20 p-5 text-ink">
            <p className="font-display text-2xl text-magenta">
              Phones can’t open localhost
            </p>
            <p className="mt-2 text-sm text-muted">
              These QRs currently point at this computer only. On the same
              Wi‑Fi, open the host page as{" "}
              <code className="text-ink">http://YOUR-LAN-IP:3000/host/teams</code>{" "}
              (find YOUR-LAN-IP with{" "}
              <code className="text-ink">ipconfig getifaddr en0</code>
              ), or paste that base URL below so the codes update.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <input
                className="min-w-[16rem] flex-1 rounded-xl border border-magenta/20 bg-white px-3 py-2 text-sm"
                value={draftOrigin}
                onChange={(e) => setDraftOrigin(e.target.value)}
                placeholder="http://192.168.1.81:3000"
                spellCheck={false}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => saveOrigin(draftOrigin)}
              >
                Update QR links
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>
              QR base: <code className="text-ink">{origin}</code>
            </span>
            {editingOrigin ? (
              <>
                <input
                  className="min-w-[14rem] flex-1 rounded-xl border border-magenta/20 bg-white px-3 py-2 text-ink"
                  value={draftOrigin}
                  onChange={(e) => setDraftOrigin(e.target.value)}
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="btn btn-ghost text-sm"
                  onClick={() => saveOrigin(draftOrigin)}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="btn btn-ghost text-sm"
                  onClick={() => {
                    setEditingOrigin(false);
                    setDraftOrigin(origin);
                  }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-ghost text-sm"
                onClick={() => setEditingOrigin(true)}
              >
                Change link
              </button>
            )}
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {snapshot.teams.map((team) => {
            const url = origin ? `${origin}/team/${team.join_token}` : "";
            return (
              <div
                key={team.id}
                className="surface rounded-3xl p-6 text-center text-ink"
              >
                <h3 className="font-display text-3xl text-magenta">
                  {team.name}
                </h3>
                <div className="mx-auto mt-5 inline-flex rounded-2xl bg-white p-4">
                  {url ? (
                    <QRCodeSVG value={url} size={180} level="M" />
                  ) : (
                    <div className="h-[180px] w-[180px] animate-pulse bg-pink/30" />
                  )}
                </div>
                <p className="mt-4 break-all text-xs text-muted">{url}</p>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
