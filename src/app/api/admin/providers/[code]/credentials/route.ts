import { requireAdminApi } from "@/lib/admin/guard";
import { writeAuditLog } from "@/lib/audit";
import { encryptSecret } from "@/lib/crypto/secret-box";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { z } from "zod";

type Ctx = { params: Promise<{ code: string }> };

const schema = z.object({ secret: z.string().min(8).max(8000) });

export async function PUT(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { code } = await context.params;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError("Credencial inválida.", 400);
  }
  const secret = parsed.data.secret.trim();
  const lastFour = secret.slice(-4);
  await prisma.providerCredential.upsert({
    where: { providerCode: code },
    create: {
      providerCode: code,
      ciphertext: encryptSecret(secret),
      lastFour,
      updatedById: admin.id,
    },
    update: {
      ciphertext: encryptSecret(secret),
      lastFour,
      updatedById: admin.id,
    },
  });
  await writeAuditLog({
    userId: admin.id,
    action: "admin.provider.credential.update",
    metadata: { code, lastFour },
  });
  return jsonOk({ credentialMask: `••••${lastFour}` });
}
