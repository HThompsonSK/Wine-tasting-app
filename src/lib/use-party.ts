"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PartySnapshot } from "./types";

export function usePartySnapshot(pollMs = 1500) {
  const [snapshot, setSnapshot] = useState<PartySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Server clock minus this device's clock, so every phone counts down together.
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/party", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to load party");
      }
      const data = (await res.json()) as PartySnapshot;
      if (mounted.current) {
        if (data.server_now) {
          setClockOffsetMs(new Date(data.server_now).getTime() - Date.now());
        }
        setSnapshot(data);
        setError(null);
      }
    } catch (err) {
      if (mounted.current) {
        setError(err instanceof Error ? err.message : "Failed to load");
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    const id = setInterval(refresh, pollMs);
    return () => {
      mounted.current = false;
      clearInterval(id);
    };
  }, [refresh, pollMs]);

  return { snapshot, error, loading, refresh, clockOffsetMs };
}
