import { redirect } from "next/navigation";

import { getCurrentUser, requireUser, type SessionUser } from "@/lib/auth/session";
import { jsonError } from "@/lib/http";

export function isAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

export async function ensureAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (!isAdminEmail(user.email)) {
    redirect("/dashboard");
  }
  return user;
}

export async function requireAdminApi(): Promise<SessionUser | Response> {
  try {
    const user = await requireUser();
    if (!isAdminEmail(user.email)) {
      return jsonError("Acesso administrativo necessário.", 403);
    }
    return user;
  } catch {
    return jsonError("Autenticação necessária.", 401);
  }
}
