import { Prisma } from "@prisma/client";

import {
  LOGIN_RATE_LIMIT,
  PASSWORD_RESET_TTL_MS,
  REGISTER_RATE_LIMIT,
  RESET_RATE_LIMIT,
} from "@/lib/auth/constants";
import {
  createSession,
  destroySession,
  setSessionCookie,
  type SessionUser,
} from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/crypto/password";
import { createOpaqueToken, hashToken } from "@/lib/crypto/tokens";
import { prisma } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from "@/lib/validation/auth";

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code: "VALIDATION" | "CONFLICT" | "UNAUTHORIZED" | "RATE_LIMITED" | "NOT_FOUND" | "FORBIDDEN",
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function toPublicUser(user: {
  id: string;
  name: string;
  email: string;
  preferredLanguage: string;
  timezone: string;
}): SessionUser {
  return user;
}

export async function registerUser(
  raw: RegisterInput,
  meta: { userAgent?: string | null; ip?: string | null },
): Promise<SessionUser> {
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AuthError(parsed.error.issues[0]?.message ?? "Dados inválidos.", "VALIDATION");
  }

  const rate = consumeRateLimit(
    `register:${meta.ip ?? "unknown"}`,
    REGISTER_RATE_LIMIT.limit,
    REGISTER_RATE_LIMIT.windowMs,
  );
  if (!rate.allowed) {
    throw new AuthError("Muitas tentativas. Aguarde e tente de novo.", "RATE_LIMITED");
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
      },
      select: {
        id: true,
        name: true,
        email: true,
        preferredLanguage: true,
        timezone: true,
      },
    });

    const { ensureUserEntitlement } = await import("@/lib/usage/service");
    await ensureUserEntitlement(user.id);

    const session = await createSession({
      userId: user.id,
      userAgent: meta.userAgent,
      ip: meta.ip,
    });
    await setSessionCookie(session.token, session.expiresAt);
    return toPublicUser(user);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AuthError("Já existe uma conta com este e-mail.", "CONFLICT");
    }
    throw error;
  }
}

export async function loginUser(
  raw: LoginInput,
  meta: { userAgent?: string | null; ip?: string | null },
): Promise<SessionUser> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AuthError(parsed.error.issues[0]?.message ?? "Dados inválidos.", "VALIDATION");
  }

  const rateKey = `login:${meta.ip ?? "unknown"}:${parsed.data.email}`;
  const rate = consumeRateLimit(rateKey, LOGIN_RATE_LIMIT.limit, LOGIN_RATE_LIMIT.windowMs);
  if (!rate.allowed) {
    throw new AuthError("Muitas tentativas. Aguarde e tente de novo.", "RATE_LIMITED");
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });

  const valid = user ? await verifyPassword(user.passwordHash, parsed.data.password) : false;
  if (!user || !valid) {
    throw new AuthError("E-mail ou senha incorretos.", "UNAUTHORIZED");
  }

  if (user.status === "BLOCKED") {
    throw new AuthError("Esta conta está bloqueada.", "FORBIDDEN");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastAccessAt: new Date() },
  });

  const session = await createSession({
    userId: user.id,
    userAgent: meta.userAgent,
    ip: meta.ip,
  });
  await setSessionCookie(session.token, session.expiresAt);

  return toPublicUser({
    id: user.id,
    name: user.name,
    email: user.email,
    preferredLanguage: user.preferredLanguage,
    timezone: user.timezone,
  });
}

export async function logoutUser(): Promise<void> {
  await destroySession();
}

export async function requestPasswordReset(
  raw: { email: string },
  meta: { ip?: string | null },
): Promise<{ accepted: true; resetTokenForDev?: string }> {
  const parsed = passwordResetRequestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AuthError(parsed.error.issues[0]?.message ?? "Dados inválidos.", "VALIDATION");
  }

  const rate = consumeRateLimit(
    `reset:${meta.ip ?? "unknown"}`,
    RESET_RATE_LIMIT.limit,
    RESET_RATE_LIMIT.windowMs,
  );
  if (!rate.allowed) {
    throw new AuthError("Muitas tentativas. Aguarde e tente de novo.", "RATE_LIMITED");
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  // Resposta uniforme para não revelar existência do e-mail.
  if (!user) {
    return { accepted: true };
  }

  const token = createOpaqueToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    },
  });

  // Envio de e-mail fica para etapa futura. Em desenvolvimento devolvemos o token só para testes locais.
  if (process.env.NODE_ENV !== "production") {
    return { accepted: true, resetTokenForDev: token };
  }

  return { accepted: true };
}

export async function confirmPasswordReset(raw: {
  token: string;
  password: string;
}): Promise<void> {
  const parsed = passwordResetConfirmSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AuthError(parsed.error.issues[0]?.message ?? "Dados inválidos.", "VALIDATION");
  }

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(parsed.data.token) },
  });

  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    throw new AuthError("Link de recuperação inválido ou expirado.", "NOT_FOUND");
  }

  const passwordHash = await hashPassword(parsed.data.password);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.session.deleteMany({ where: { userId: record.userId } }),
  ]);
}
