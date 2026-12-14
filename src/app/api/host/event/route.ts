import { jsonError, jsonOk } from "@/lib/api";
import { isHostAuthenticated } from "@/lib/auth";
import { getRound, PHASE_ORDER, TOTAL_ROUNDS } from "@/lib/constants";
import { setPhase, updateEvent } from "@/lib/party";
import type { EventPhase } from "@/lib/types";

export async function POST(request: Request) {
  if (!(await isHostAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const body = await request.json().catch(() => ({}));
  const action = body.action as string;

  try {
    if (action === "set_phase") {
      const phase = body.phase as EventPhase;
      if (!PHASE_ORDER.includes(phase)) {
        return jsonError("Invalid phase");
      }
      const event = await setPhase(phase);
      return jsonOk({ event });
    }

    if (action === "next_phase") {
      const current = body.current as EventPhase;
      const idx = PHASE_ORDER.indexOf(current);
      if (idx < 0 || idx >= PHASE_ORDER.length - 1) {
        return jsonError("Cannot advance phase");
      }
      const event = await setPhase(PHASE_ORDER[idx + 1]);
      return jsonOk({ event });
    }

    if (action === "set_round") {
      const round = Number(body.round);
      if (!Number.isInteger(round) || round < 1 || round > TOTAL_ROUNDS) {
        return jsonError("Invalid round");
      }
      const event = await updateEvent({
        phase: "play",
        current_round: round,
        timer_ends_at: null,
        timer_remaining_ms: null,
      });
      return jsonOk({ event });
    }

    if (action === "start_timer") {
      const round = Number(body.round);
      const fallback =
        Number.isInteger(round) && round >= 1 && round <= TOTAL_ROUNDS
          ? getRound(round).durationMs
          : getRound(1).durationMs;
      const durationMs = Number(body.durationMs) || fallback;
      const event = await updateEvent({
        timer_ends_at: new Date(Date.now() + durationMs).toISOString(),
        timer_remaining_ms: null,
      });
      return jsonOk({ event });
    }

    if (action === "pause_timer") {
      const endsAt = body.endsAt as string | null;
      if (!endsAt) {
        return jsonError("No active timer");
      }
      const remaining = Math.max(0, new Date(endsAt).getTime() - Date.now());
      const event = await updateEvent({
        timer_ends_at: null,
        timer_remaining_ms: remaining,
      });
      return jsonOk({ event });
    }

    if (action === "resume_timer") {
      const remaining = Number(body.remainingMs);
      if (!Number.isFinite(remaining) || remaining <= 0) {
        return jsonError("Nothing to resume");
      }
      const event = await updateEvent({
        timer_ends_at: new Date(Date.now() + remaining).toISOString(),
        timer_remaining_ms: null,
      });
      return jsonOk({ event });
    }

    if (action === "reset_timer") {
      const event = await updateEvent({
        timer_ends_at: null,
        timer_remaining_ms: null,
      });
      return jsonOk({ event });
    }

    return jsonError("Unknown action");
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed", 500);
  }
}
