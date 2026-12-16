import { z } from "zod";

import {
  AudioListenError,
  getAudioAccompanimentPreference,
  setAudioAccompanimentPreference,
} from "@/lib/audio/listen-service";
import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";

export async function GET() {
  try {
    const user = await requireUser();
    const allowed = await getAudioAccompanimentPreference(user.id);
    return jsonOk({ allowed });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    throw error;
  }
}

const schema = z.object({ allowed: z.boolean() });

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("Dados inválidos.", 400);
    }
    const updated = await setAudioAccompanimentPreference(user.id, parsed.data.allowed);
    return jsonOk({ allowed: updated.adminAudioAccompanimentAllowed });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      return jsonError(error.message, 401, "UNAUTHORIZED");
    }
    if (error instanceof AudioListenError) {
      return jsonError(error.message, error.status);
    }
    throw error;
  }
}
