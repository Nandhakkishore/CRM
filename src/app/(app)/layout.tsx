import { requireUser } from "@/lib/session-guard";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser({ allowMustChangePassword: true });

  const unreadNotifications = await prisma.notification.count({
    where: { recipientId: user.id, readAt: null },
  });

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      }}
      unreadNotifications={unreadNotifications}
    >
      {children}
    </AppShell>
  );
}
