import { createHash, randomBytes } from "node:crypto";

export function createOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashIp(ip: string | null | undefined, secret: string): string | null {
  if (!ip) {
    return null;
  }

  return createHash("sha256").update(`${secret}:${ip}`).digest("hex");
}
