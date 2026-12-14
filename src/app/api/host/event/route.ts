import { jsonError, jsonOk } from "@/lib/api";
import { isHostAuthenticated } from "@/lib/auth";
import { PHASE_ORDER } from "@/lib/constants";
import { getRound, validateRoundSettings } from "@/lib/game/rounds";
import {
  getEvent,
  getRounds,
  saveRoundSettings,
  setPhase,
  updateEvent,
} from "@/lib/party";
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
      const rounds = await getRounds();
      if (!Number.isInteger(round) || round < 1 || round > rounds.length) {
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
      // The round length comes from the saved settings, not the browser.
      const current = await getEvent();
      const durationMs = getRound(
        await getRounds(),
        current.current_round || 1,
      ).durationMs;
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

    if (action === "add_time") {
      const extraMs = Number(body.extraMs);
      if (!Number.isInteger(extraMs) || extraMs <= 0 || extraMs > 30 * 60_000) {
        return jsonError("Invalid extra time");
      }
      const current = await getEvent();
      const now = Date.now();
      const base = current.timer_ends_at
        ? Math.max(now, new Date(current.timer_ends_at).getTime())
        : now + (current.timer_remaining_ms ?? 0);
      const event = await updateEvent({
        timer_ends_at: new Date(base + extraMs).toISOString(),
        timer_remaining_ms: null,
      });
      return jsonOk({ event });
    }

    if (action === "save_round_settings") {
      const current = await getEvent();
      if (current.phase === "play" || current.phase === "ceremony") {
        return jsonError(
          "Round settings are locked once play has started",
          409,
        );
      }
      const result = validateRoundSettings(body.settings);
      if (!result.ok) return jsonError(result.error);
      const event = await saveRoundSettings(result.settings);
      return jsonOk({ event, settings: result.settings });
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
