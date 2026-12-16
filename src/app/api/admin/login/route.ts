import {
  applyAdminSessionCookie,
  compareAdminPassword,
  createAdminSessionToken,
  isAdminPasswordConfigured,
} from "@/lib/admin/session";
import { writeAuditLog } from "@/lib/audit";
import { jsonError, jsonOk } from "@/lib/http";

export async function POST(request: Request) {
  if (!isAdminPasswordConfigured()) {
    return jsonError("Painel administrativo não configurado no servidor.", 503);
  }

  const body = (await request.json().catch(() => ({}))) as { password?: string };
  const password = typeof body.password === "string" ? body.password : "";

  if (!compareAdminPassword(password)) {
    await writeAuditLog({
      action: "admin.login.fail",
      metadata: { reason: "bad_password" },
    });
    return jsonError("Senha incorreta.", 401);
  }

  if (!createAdminSessionToken()) {
    return jsonError("Defina ADMIN_PASSWORD ou ADMIN_SESSION_SECRET.", 503);
  }

  const response = jsonOk({ ok: true });
  applyAdminSessionCookie(response);
  await writeAuditLog({ action: "admin.login.ok" });
  return response;
}
