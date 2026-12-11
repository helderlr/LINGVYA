import { connection } from "next/server";

import { jsonOk } from "@/lib/http";
import { prisma } from "@/lib/db";

export async function GET() {
  await connection();

  let database: "up" | "down" = "down";
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "up";
  } catch {
    database = "down";
  }

  const body = {
    ok: database === "up",
    service: "lingvya",
    database,
    time: new Date().toISOString(),
  };

  return jsonOk(body, { status: database === "up" ? 200 : 503 });
}
