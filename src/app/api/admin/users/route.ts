import { z } from "zod";

import { requireAdminApi } from "@/lib/admin/guard";
import { createAdminUser, listAdminUsers } from "@/lib/admin/users";
import { jsonError, jsonOk } from "@/lib/http";
import { passwordSchema } from "@/lib/validation/auth";

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: passwordSchema,
  timezone: z.string().max(80).optional(),
  preferredLanguage: z.string().max(16).optional(),
  monthlyMeetingSecondsLimit: z.number().int().positive().nullable().optional(),
});

export async function GET() {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const users = await listAdminUsers();
  return jsonOk({ users });
}

export async function POST(request: Request) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const parsed = createSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Dados inválidos.", 400);
  }
  try {
    const user = await createAdminUser({ ...parsed.data, actorId: admin.id });
    return jsonOk({
      user: { id: user.id, name: user.name, email: user.email, status: user.status },
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Falha ao criar.", 409);
  }
}
