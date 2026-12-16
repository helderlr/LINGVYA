import { redirect } from "next/navigation";

import { hasAdminSession, isAdminPasswordConfigured } from "@/lib/admin/session";
import { jsonError } from "@/lib/http";

export async function ensureAdmin(): Promise<void> {
  if (!isAdminPasswordConfigured()) {
    redirect("/admin/login?erro=config");
  }
  if (!(await hasAdminSession())) {
    redirect("/admin/login");
  }
}

export async function requireAdminApi(): Promise<true | Response> {
  if (!isAdminPasswordConfigured()) {
    return jsonError("Painel administrativo não configurado (ADMIN_PASSWORD).", 503);
  }
  if (!(await hasAdminSession())) {
    return jsonError("Acesso administrativo necessário.", 401);
  }
  return true;
}
