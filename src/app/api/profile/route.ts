import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { requireApiUser } from "@/lib/session-guard";
import { updateProfileSchema } from "@/lib/validators/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiUser(request, { allowMustChangePassword: true });
    return privateJsonResponse({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, meta } = await requireApiUser(request, {
      allowMustChangePassword: true,
    });
    const body: unknown = await request.json();
    const parsed = updateProfileSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: user.id },
        data: { name: parsed.name },
        select: { id: true, name: true, email: true, role: { select: { key: true } } },
      });
      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "profile.updated",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { fields: ["name"] },
        },
        tx,
      );
      return row;
    });

    return privateJsonResponse({
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role.key,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
