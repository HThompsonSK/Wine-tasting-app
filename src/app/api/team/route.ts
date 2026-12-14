import { jsonError, jsonOk } from "@/lib/api";
import { AWARD_DEFS } from "@/lib/constants";
import {
  claimTeam,
  getTeamByToken,
  renameTeamByToken,
  setVote,
} from "@/lib/party";
import type { VoteCategory } from "@/lib/types";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const action = body.action as string;

  try {
    if (action === "claim") {
      const token = String(body.token || "");
      const name = String(body.name || "").trim();
      if (!token || !name) return jsonError("Token and name required");
      const team = await claimTeam(token, name);
      return jsonOk({ team });
    }

    if (action === "rename") {
      const token = String(body.token || "");
      const teamName = String(body.teamName || "").trim();
      if (!token) return jsonError("Token required");
      if (!teamName) return jsonError("Team name required");
      if (teamName.length > 40) return jsonError("Team name is too long");
      const team = await renameTeamByToken(token, teamName);
      return jsonOk({ team });
    }

    if (action === "vote") {
      const token = String(body.token || "");
      const bottleId = String(body.bottleId || "");
      const category = body.category as VoteCategory;
      const enabled = Boolean(body.enabled);
      if (!token || !bottleId || !category) {
        return jsonError("token, bottleId, and category required");
      }
      if (!AWARD_DEFS.some((a) => a.category === category)) {
        return jsonError("Invalid category");
      }
      const team = await getTeamByToken(token);
      if (!team) return jsonError("Invalid team", 404);
      if (!team.claimed_by) {
        return jsonError("Team not claimed yet", 403);
      }
      await setVote(team.id, bottleId, category, enabled);
      return jsonOk({ ok: true });
    }

    return jsonError("Unknown action");
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed", 500);
  }
}
