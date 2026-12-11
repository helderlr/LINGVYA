import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

export async function writeAuditLog(input: {
  userId?: string | null;
  meetingId?: string | null;
  action: string;
  metadata?: Record<string, unknown> | null;
}) {
  await prisma.auditLog.create({
    data: {
      userId: input.userId ?? null,
      meetingId: input.meetingId ?? null,
      action: input.action,
      metadata:
        input.metadata == null
          ? undefined
          : (input.metadata as Prisma.InputJsonValue),
    },
  });
}
