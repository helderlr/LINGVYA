import { z } from "zod";

import { requireAdminApi } from "@/lib/admin/guard";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

const schema = z.object({
  feature: z.enum(["TRANSCRIPTION", "TRANSLATION", "REALTIME_AUDIO", "LANGUAGE_ID", "SPEAKER_ID"]),
  providerCode: z.string().min(1),
});

export async function PUT(request: Request) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError("Ligação inválida.", 400);
  }
  const row = await prisma.featureProviderBinding.upsert({
    where: { feature: parsed.data.feature },
    create: parsed.data,
    update: { providerCode: parsed.data.providerCode },
  });
  await writeAuditLog({
    userId: admin.id,
    action: "admin.feature.binding",
    metadata: parsed.data,
  });
  return jsonOk({ binding: row });
}
