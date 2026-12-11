import { logoutUser } from "@/lib/auth/service";
import { jsonOk } from "@/lib/http";

export async function POST() {
  await logoutUser();
  return jsonOk({ ok: true });
}
