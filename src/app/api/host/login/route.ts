import { jsonError, jsonOk } from "@/lib/api";
import { setHostSession, verifyHostPassword } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const password = typeof body.password === "string" ? body.password : "";
  if (!verifyHostPassword(password)) {
    return jsonError("Incorrect password", 401);
  }
  await setHostSession();
  return jsonOk({ ok: true });
}
