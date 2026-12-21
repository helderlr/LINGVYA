import { z } from "zod";

import { requireAdminApi } from "@/lib/admin/guard";
import { getAdminUser, setUserStatus, updateAdminUser } from "@/lib/admin/users";
import { jsonError, jsonOk } from "@/lib/http";
import { passwordSchema } from "@/lib/validation/auth";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(254).optional(),
  timezone: z.string().max(80).optional(),
  preferredLanguage: z.string().max(16).optional(),
  monthlyMeetingSecondsLimit: z.number().int().positive().nullable().optional(),
  password: passwordSchema.optional(),
  status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
  adminMicMode: z.enum(["voice", "ambient"]).optional(),
  adminTranslationVoice: z.boolean().optional(),
  adminSpeechEnabled: z.boolean().optional(),
  adminSpeechRate: z.number().min(0.7).max(1.8).optional(),
  adminSpeechVoice: z.enum(["auto", "male", "female"]).optional(),
});

export async function GET(_request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const user = await getAdminUser(id);
  if (!user) {
    return jsonError("Utilizador não encontrado.", 404);
  }
  return jsonOk({ user });
}

export async function PATCH(request: Request, context: Ctx) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await request.json());
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Dados inválidos.", 400);
  }
  if (parsed.data.status) {
    await setUserStatus(id, parsed.data.status, null);
  }
  const { status: _s, ...rest } = parsed.data;
  if (Object.keys(rest).length > 0) {
    await updateAdminUser(id, { ...rest, actorId: null });
  }
  const user = await getAdminUser(id);
  return jsonOk({ user });
}
