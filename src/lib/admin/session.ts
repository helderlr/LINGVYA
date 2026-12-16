import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  ADMIN_COOKIE_NAME,
  compareAdminPassword,
  createAdminSessionToken,
  isAdminPasswordConfigured,
  verifyAdminToken,
} from "@/lib/admin/admin-token";

export {
  ADMIN_COOKIE_NAME,
  compareAdminPassword,
  createAdminSessionToken,
  isAdminPasswordConfigured,
  verifyAdminToken,
};

export async function applyAdminSessionCookie(response: NextResponse): Promise<void> {
  const token = await createAdminSessionToken();
  if (!token) return;
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function hasAdminSession(): Promise<boolean> {
  const jar = await cookies();
  return verifyAdminToken(jar.get(ADMIN_COOKIE_NAME)?.value);
}
