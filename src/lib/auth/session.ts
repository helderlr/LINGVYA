import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { createOpaqueToken, hashIp, hashToken } from "@/lib/crypto/tokens";
import { SESSION_COOKIE_NAME, SESSION_TTL_MS } from "@/lib/auth/constants";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  preferredLanguage: string;
  timezone: string;
};

export async function createSession(input: {
  userId: string;
  userAgent?: string | null;
  ip?: string | null;
}): Promise<{ token: string; expiresAt: Date }> {
  const env = getEnv();
  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      userId: input.userId,
      tokenHash: hashToken(token),
      expiresAt,
      userAgent: input.userAgent?.slice(0, 300) ?? null,
      ipHash: hashIp(input.ip, env.AUTH_SECRET),
    },
  });

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
  });
}

export async function readSessionToken(): Promise<string | undefined> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE_NAME)?.value;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = await readSessionToken();
  if (!token) {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          preferredLanguage: true,
          timezone: true,
          status: true,
          lastAccessAt: true,
        },
      },
    },
  });

  if (!session || session.expiresAt.getTime() <= Date.now()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    }
    return null;
  }

  if (session.user.status === "BLOCKED") {
    await prisma.session.deleteMany({ where: { userId: session.user.id } }).catch(() => undefined);
    await clearSessionCookie();
    return null;
  }

  const stale =
    !session.user.lastAccessAt || Date.now() - session.user.lastAccessAt.getTime() > 5 * 60 * 1000;
  if (stale) {
    void prisma.user
      .update({ where: { id: session.user.id }, data: { lastAccessAt: new Date() } })
      .catch(() => undefined);
  }

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    preferredLanguage: session.user.preferredLanguage,
    timezone: session.user.timezone,
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthRequiredError();
  }
  return user;
}

export async function ensureUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function destroySession(): Promise<void> {
  const token = await readSessionToken();
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  await clearSessionCookie();
}

export class AuthRequiredError extends Error {
  constructor() {
    super("Autenticação necessária.");
    this.name = "AuthRequiredError";
  }
}
