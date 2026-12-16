import { clearAdminSessionCookie } from "@/lib/admin/session";
import { writeAuditLog } from "@/lib/audit";
import { jsonOk } from "@/lib/http";

export async function POST() {
  await writeAuditLog({ action: "admin.logout" });
  const response = jsonOk({ ok: true });
  clearAdminSessionCookie(response);
  return response;
}
