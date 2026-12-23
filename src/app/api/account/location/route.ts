import { z } from "zod";

import { AuthRequiredError, requireUser } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http";
import {
  getLocationState,
  LocationError,
  reportUserLocation,
  setLocationConsent,
} from "@/lib/location/location-service";

const consentSchema = z.object({ allowed: z.boolean() });

const reportSchema = z.union([
  z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(1_000_000).nullable().optional(),
    source: z.literal("bidirectional-start").optional(),
  }),
  z.object({ error: z.string().min(1).max(200) }),
]);

function fail(error: unknown) {
  if (error instanceof AuthRequiredError) {
    return jsonError(error.message, 401, "UNAUTHORIZED");
  }
  if (error instanceof LocationError) {
    return jsonError(error.message, error.status, error.code);
  }
  throw error;
}

export async function GET() {
  try {
    const user = await requireUser();
    return jsonOk(await getLocationState(user.id));
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const parsed = consentSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("Dados inválidos.", 400);
    }
    return jsonOk(await setLocationConsent(user.id, parsed.data.allowed));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const parsed = reportSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return jsonError("Localização inválida.", 400);
    }
    const data = parsed.data;
    if ("error" in data) {
      return jsonOk(await reportUserLocation(user.id, { error: data.error }));
    }
    return jsonOk(
      await reportUserLocation(
        user.id,
        {
          latitude: data.latitude,
          longitude: data.longitude,
          accuracy: data.accuracy ?? null,
        },
        { allowWithoutRequest: data.source === "bidirectional-start" },
      ),
    );
  } catch (error) {
    return fail(error);
  }
}
