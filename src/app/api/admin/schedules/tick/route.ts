import { requireAdminApi } from "@/lib/admin/guard";
import { jsonError, jsonOk } from "@/lib/http";
import { evaluateSchedules } from "@/lib/schedules/engine";

export async function POST(request: Request) {
  const cron = process.env.CRON_SECRET?.trim();
  const header = request.headers.get("authorization");
  const cronOk = Boolean(cron) && header === `Bearer ${cron}`;
  if (!cronOk) {
    const admin = await requireAdminApi();
    if (admin instanceof Response) return admin;
  } else if (!cron) {
    return jsonError("CRON_SECRET ausente.", 503);
  }
  const alerts = await evaluateSchedules();
  return jsonOk({ checkedAt: new Date().toISOString(), alerts });
}
