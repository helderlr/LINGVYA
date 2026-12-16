import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "lingvya_admin";
const TOKEN_MAX_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeEnvValue(value: string | undefined): string {
  return (value || "").replace(/\r/g, "").trim();
}

function getSigningSecret(): string {
  const session = normalizeEnvValue(process.env.ADMIN_SESSION_SECRET);
  if (session) return session;
  return normalizeEnvValue(process.env.ADMIN_PASSWORD);
}

export function createAdminSessionToken(): string {
  const exp = Date.now() + TOKEN_MAX_MS;
  const payload = Buffer.from(JSON.stringify({ exp }), "utf8").toString("base64url");
  const secret = getSigningSecret();
  if (!secret) return "";
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const secret = getSigningSecret();
  if (!secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;
  try {
    if (!timingSafeEqual(a, b)) return false;
  } catch {
    return false;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: number };
    return typeof data.exp === "number" && data.exp >= Date.now();
  } catch {
    return false;
  }
}

export function compareAdminPassword(provided: string): boolean {
  const expected = normalizeEnvValue(process.env.ADMIN_PASSWORD);
  const normalized = (provided || "").replace(/\r/g, "").trim();
  if (!expected || !normalized) return false;
  const a = Buffer.from(normalized, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function applyAdminSessionCookie(response: NextResponse): void {
  const token = createAdminSessionToken();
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

export function isAdminPasswordConfigured(): boolean {
  return Boolean(normalizeEnvValue(process.env.ADMIN_PASSWORD));
}
