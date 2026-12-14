import { jsonOk } from "@/lib/api";
import { clearHostSession } from "@/lib/auth";

export async function POST() {
  await clearHostSession();
  return jsonOk({ ok: true });
}
