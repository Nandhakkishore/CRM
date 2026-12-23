import { prisma } from "@/lib/db";
import { privateJsonResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return privateJsonResponse({ status: "ok" }, { status: 200 });
  } catch {
    return privateJsonResponse({ status: "unavailable" }, { status: 503 });
  }
}
