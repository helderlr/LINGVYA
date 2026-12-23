import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

/** Se o painel do admin deixar de consultar por este tempo, o pedido de localização expira. */
const ADMIN_HEARTBEAT_MS = 45_000;
/** Sem nova posição por este tempo, a localização é tratada como a última conhecida. */
const STALE_MS = 20_000;

export class LocationError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "LocationError";
  }
}

/** Encerra o pedido, mas mantém a última localização conhecida. */
const STOPPED = {
  adminLocationActive: false,
  adminLocationSeenAt: null,
} as const;

const CLEARED_LOCATION = {
  ...STOPPED,
  locationLatitude: null,
  locationLongitude: null,
  locationAccuracy: null,
  locationUpdatedAt: null,
  locationError: null,
} as const;

const SELECT = {
  id: true,
  adminLocationAllowed: true,
  adminLocationActive: true,
  adminLocationSeenAt: true,
  locationLatitude: true,
  locationLongitude: true,
  locationAccuracy: true,
  locationUpdatedAt: true,
  locationError: true,
} as const;

export type LocationState = {
  allowed: boolean;
  /** O admin pediu a localização, mesmo antes da confirmação do utilizador. */
  requested: boolean;
  active: boolean;
  location: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    updatedAt: string;
    stale: boolean;
  } | null;
  error: string | null;
};

async function load(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: SELECT });
  if (!user) {
    throw new LocationError("Utilizador não encontrado.", "NOT_FOUND", 404);
  }
  if (
    user.adminLocationActive &&
    (!user.adminLocationSeenAt || Date.now() - user.adminLocationSeenAt.getTime() > ADMIN_HEARTBEAT_MS)
  ) {
    return prisma.user.update({ where: { id: userId }, data: STOPPED, select: SELECT });
  }
  return user;
}

function serialize(user: Awaited<ReturnType<typeof load>>): LocationState {
  const active = user.adminLocationAllowed && user.adminLocationActive;
  const hasFix =
    user.adminLocationAllowed &&
    user.locationLatitude != null &&
    user.locationLongitude != null &&
    user.locationUpdatedAt;
  return {
    allowed: user.adminLocationAllowed,
    requested: user.adminLocationActive,
    active,
    location: hasFix
      ? {
          latitude: user.locationLatitude!,
          longitude: user.locationLongitude!,
          accuracy: user.locationAccuracy,
          updatedAt: user.locationUpdatedAt!.toISOString(),
          stale: !active || Date.now() - user.locationUpdatedAt!.getTime() > STALE_MS,
        }
      : null,
    error: user.locationError,
  };
}

export async function getLocationState(userId: string) {
  return serialize(await load(userId));
}

/** Leitura pelo admin: renova o pedido enquanto o painel estiver aberto. */
export async function getAdminLocationState(userId: string) {
  const user = await load(userId);
  if (user.adminLocationActive) {
    const refreshed = await prisma.user.update({
      where: { id: userId },
      data: { adminLocationSeenAt: new Date() },
      select: SELECT,
    });
    return serialize(refreshed);
  }
  return serialize(user);
}

export async function setLocationConsent(userId: string, allowed: boolean) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: allowed ? { adminLocationAllowed: true } : { adminLocationAllowed: false, ...CLEARED_LOCATION },
    select: SELECT,
  });
  await writeAuditLog({
    userId,
    action: allowed ? "user.location.consent_on" : "user.location.consent_off",
  });
  return serialize(user);
}

export async function startAdminLocation(userId: string) {
  const current = await load(userId);
  const user = await prisma.user.update({
    where: { id: userId },
    data: current.adminLocationActive
      ? { adminLocationSeenAt: new Date() }
      : { adminLocationActive: true, adminLocationSeenAt: new Date(), locationError: null },
    select: SELECT,
  });
  if (!current.adminLocationActive) {
    await writeAuditLog({ action: "admin.location.start", metadata: { targetUserId: userId } });
  }
  return serialize(user);
}

export async function stopAdminLocation(userId: string) {
  const user = await prisma.user.update({ where: { id: userId }, data: STOPPED, select: SELECT });
  await writeAuditLog({ action: "admin.location.stop", metadata: { targetUserId: userId } });
  return serialize(user);
}

export async function reportUserLocation(
  userId: string,
  input: { latitude: number; longitude: number; accuracy: number | null } | { error: string },
  options: { allowWithoutRequest?: boolean } = {},
) {
  const current = await load(userId);
  if (!current.adminLocationActive && !options.allowWithoutRequest) {
    throw new LocationError("Nenhum pedido de localização ativo.", "NOT_ACTIVE", 409);
  }
  const user = await prisma.user.update({
    where: { id: userId },
    data:
      "error" in input
        ? { locationError: input.error.slice(0, 200) }
        : {
            // A permissão do browser já foi concedida pelo utilizador.
            adminLocationAllowed: true,
            locationLatitude: input.latitude,
            locationLongitude: input.longitude,
            locationAccuracy: input.accuracy,
            locationUpdatedAt: new Date(),
            locationError: null,
          },
    select: SELECT,
  });
  return serialize(user);
}
