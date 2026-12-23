import { prisma } from "@/lib/db";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { requireApiUser } from "@/lib/session-guard";
import { markNotificationReadSchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiUser(request);

    const [unreadCount, items] = await Promise.all([
      prisma.notification.count({ where: { recipientId: user.id, readAt: null } }),
      prisma.notification.findMany({
        where: { recipientId: user.id },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          entityType: true,
          entityId: true,
          readAt: true,
          createdAt: true,
        },
      }),
    ]);

    return privateJsonResponse({
      unreadCount,
      items: items.map((n) => ({
        ...n,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireApiUser(request);
    const body: unknown = await request.json();
    const parsed = markNotificationReadSchema.parse(body);

    const now = new Date();
    if (parsed.markAll) {
      await prisma.notification.updateMany({
        where: { recipientId: user.id, readAt: null },
        data: { readAt: now },
      });
    } else if (parsed.id) {
      await prisma.notification.updateMany({
        where: { id: parsed.id, recipientId: user.id, readAt: null },
        data: { readAt: now },
      });
    }

    const unreadCount = await prisma.notification.count({
      where: { recipientId: user.id, readAt: null },
    });

    return privateJsonResponse({ success: true, unreadCount });
  } catch (err) {
    return handleApiError(err);
  }
}
