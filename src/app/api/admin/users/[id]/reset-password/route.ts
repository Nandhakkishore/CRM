import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import {
  BadRequestError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import { hashPassword } from "@/lib/security/password";
import { revokeAllUserSessions } from "@/lib/security/session";
import { requireApiPermission } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { resetUserPasswordSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid user ID.");

    const { user: actor, meta } = await requireApiPermission(request, "users", "manage", {
      entityId: id,
    });
    const body: unknown = await request.json();
    const parsed = resetUserPasswordSchema.parse(body);

    const passwordHash = await hashPassword(parsed.temporaryPassword);

    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, email: true },
      });
      if (!target) throw new NotFoundError("User not found.");

      await tx.user.update({
        where: { id: target.id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
      });
      await revokeAllUserSessions(tx, target.id);

      await writeAuditLog(
        {
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "user.password_reset",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: target.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { email: target.email, sessionsRevoked: true },
        },
        tx,
      );
    });

    return privateJsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
