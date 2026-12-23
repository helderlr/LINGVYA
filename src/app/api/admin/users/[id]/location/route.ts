import { requireAdminApi } from "@/lib/admin/guard";
import { jsonError, jsonOk } from "@/lib/http";
import {
  getAdminLocationState,
  LocationError,
  startAdminLocation,
  stopAdminLocation,
} from "@/lib/location/location-service";

type Ctx = { params: Promise<{ id: string }> };

async function handle(context: Ctx, run: (id: string) => Promise<unknown>) {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;
  const { id } = await context.params;
  try {
    return jsonOk(await run(id));
  } catch (error) {
    if (error instanceof LocationError) {
      return jsonError(error.message, error.status, error.code);
    }
    throw error;
  }
}

export async function GET(_request: Request, context: Ctx) {
  return handle(context, getAdminLocationState);
}

export async function POST(_request: Request, context: Ctx) {
  return handle(context, startAdminLocation);
}

export async function DELETE(_request: Request, context: Ctx) {
  return handle(context, stopAdminLocation);
}
