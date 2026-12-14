"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { BrandMark } from "@/components/ui";

export default function HostLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/host/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Login failed");
      }
      router.replace("/host");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="surface w-full max-w-md rounded-3xl p-8 shadow-2xl">
        <BrandMark subtitle="Enter the host password to run the night." />
        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          <label className="block text-sm text-muted">
            Password
            <input
              type="password"
              className="field mt-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
            />
          </label>
          {error ? (
            <p className="text-sm text-danger">{error}</p>
          ) : null}
          <button type="submit" className="btn btn-dark w-full" disabled={loading}>
            {loading ? "Checking…" : "Enter host mode"}
          </button>
        </form>
      </div>
    </main>
  );
}
