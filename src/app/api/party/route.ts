import { jsonOk } from "@/lib/api";
import { getSnapshot } from "@/lib/party";

export async function GET() {
  const snapshot = await getSnapshot();
  return jsonOk(snapshot);
}
