import { jsonError, jsonOk } from "@/lib/api";
import { isHostAuthenticated } from "@/lib/auth";
import { addGuest, deleteGuest, updateGuest } from "@/lib/party";

export async function POST(request: Request) {
  if (!(await isHostAuthenticated())) {
    return jsonError("Unauthorized", 401);
  }

  const body = await request.json().catch(() => ({}));
  const action = body.action as string;

  try {
    if (action === "create") {
      const name = String(body.name || "").trim();
      if (!name) return jsonError("Name required");
      const guest = await addGuest(
        name,
        body.teamId ?? null,
        body.notes ? String(body.notes) : undefined,
      );
      return jsonOk({ guest });
    }

    if (action === "update") {
      const id = String(body.id || "");
      if (!id) return jsonError("id required");
      const patch: {
        name?: string;
        team_id?: string | null;
        notes?: string | null;
      } = {};
      if (body.name != null) patch.name = String(body.name).trim();
      if (body.teamId !== undefined) patch.team_id = body.teamId;
      if (body.notes !== undefined) patch.notes = body.notes;
      const guest = await updateGuest(id, patch);
      return jsonOk({ guest });
    }

    if (action === "delete") {
      const id = String(body.id || "");
      if (!id) return jsonError("id required");
      await deleteGuest(id);
      return jsonOk({ ok: true });
    }

    return jsonError("Unknown action");
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed", 500);
  }
}
