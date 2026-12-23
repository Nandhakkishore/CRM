import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { BadRequestError, handleApiError, privateJsonResponse } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { revokeAllUserSessions } from "@/lib/security/session";
import { requireApiUser } from "@/lib/session-guard";
import { changePasswordSchema } from "@/lib/validators/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { user, meta } = await requireApiUser(request, {
      allowMustChangePassword: true,
    });
    const body: unknown = await request.json();
    const parsed = changePasswordSchema.parse(body);

    const existing = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });

    if (!existing) {
      throw new BadRequestError("Unable to update password.");
    }

    const ok = await verifyPassword(existing.passwordHash, parsed.currentPassword);
    if (!ok) {
      await writeAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "auth.password_change.failed",
        outcome: "FAILURE",
        entityType: "user",
        entityId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      throw new BadRequestError("Current password is incorrect.", {
        currentPassword: ["Current password is incorrect."],
      });
    }

    const newHash = await hashPassword(parsed.newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          mustChangePassword: false,
        },
      });
      await revokeAllUserSessions(tx, user.id);
      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "auth.password_changed",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { sessionsRevoked: true },
        },
        tx,
      );
    });

    return privateJsonResponse({
      success: true,
      reauthRequired: true,
      message: "Password updated. All active sessions have been signed out; please sign in again.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
