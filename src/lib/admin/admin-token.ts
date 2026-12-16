/** Token admin Edge-safe (Web Crypto) — usado pelo middleware sem node:crypto. */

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

function utf8Bytes(value: string): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(value);
}

function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value + "=".repeat((4 - (value.length % 4 || 4)) % 4);
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Base64Url(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    utf8Bytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, utf8Bytes(payload));
  return toBase64Url(new Uint8Array(signature as ArrayBuffer));
}

export function isAdminPasswordConfigured(): boolean {
  return Boolean(normalizeEnvValue(process.env.ADMIN_PASSWORD));
}

export function compareAdminPassword(provided: string): boolean {
  const expected = normalizeEnvValue(process.env.ADMIN_PASSWORD);
  const normalized = (provided || "").replace(/\r/g, "").trim();
  if (!expected || !normalized) return false;
  return timingSafeEqualString(normalized, expected);
}

export async function createAdminSessionToken(): Promise<string> {
  const exp = Date.now() + TOKEN_MAX_MS;
  const payload = toBase64Url(utf8Bytes(JSON.stringify({ exp })));
  const secret = getSigningSecret();
  if (!secret) return "";
  const sig = await hmacSha256Base64Url(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifyAdminToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const secret = getSigningSecret();
  if (!secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = await hmacSha256Base64Url(secret, payload);
  if (!timingSafeEqualString(sig, expectedSig)) return false;
  try {
    const data = JSON.parse(bytesToUtf8(fromBase64Url(payload))) as { exp?: number };
    return typeof data.exp === "number" && data.exp >= Date.now();
  } catch {
    return false;
  }
}
