import { jsonError, jsonOk } from "@/lib/api";
import { isHostAuthenticated } from "@/lib/auth";
import {
  checkInBottle,
  deleteBottle,
  resetTeamClaims,
  updateBottle,
  updateTeam,
} from "@/lib/party";
import { MAX_BOTTLE_PRICE_POUNDS } from "@/lib/constants";

export async function POST(request: Request) {
  if (!(await isHostAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const body = await request.json().catch(() => ({}));
  const action = body.action as string;

  try {
    if (action === "check_in") {
      const guestId = String(body.guestId || "");
      const pricePounds = Number(body.pricePounds);
      if (!guestId) return jsonError("guestId required");
      if (!Number.isFinite(pricePounds) || pricePounds < 0) {
        return jsonError("Invalid price");
      }
      if (pricePounds > MAX_BOTTLE_PRICE_POUNDS) {
        // Soft warning still allows host override via force
        if (!body.force) {
          return jsonError(
            `Price is over £${MAX_BOTTLE_PRICE_POUNDS}. Resubmit with force to allow.`,
            422,
          );
        }
      }
      const pricePence = Math.round(pricePounds * 100);
      const bottle = await checkInBottle(guestId, pricePence);
      return jsonOk({ bottle });
    }

    if (action === "update_bottle") {
      const id = String(body.id || "");
      if (!id) return jsonError("id required");
      const bottle = await updateBottle(id, {
        price_pence:
          body.pricePounds != null
            ? Math.round(Number(body.pricePounds) * 100)
            : undefined,
        number: body.number ?? undefined,
      });
      return jsonOk({ bottle });
    }

    if (action === "delete_bottle") {
      await deleteBottle(String(body.id || ""));
      return jsonOk({ ok: true });
    }

    if (action === "rename_team") {
      const team = await updateTeam(String(body.id || ""), {
        name: String(body.name || "").trim(),
      });
      return jsonOk({ team });
    }

    if (action === "reset_claims") {
      await resetTeamClaims();
      return jsonOk({ ok: true });
    }

    return jsonError("Unknown action");
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed", 500);
  }
}
