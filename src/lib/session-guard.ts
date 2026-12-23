import { cache } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/auth";
import {
  assertPermission,
  type RequestMeta,
  type SessionUser,
} from "@/lib/authz";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { hasGrant, type Action, type Resource } from "@/lib/permissions";
import { writeAuditLog } from "@/lib/audit";
import { getClientIp, getUserAgent, verifyRequestOrigin } from "@/lib/security/request";
import { validateDbSession } from "@/lib/security/session";

/**
 * Per-request cached (React cache scope = single HTTP request ONLY, never cross-user)
 * lookup validating the Auth.js cookie AND the underlying PostgreSQL Session row.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  if (!session) return null;

  const rawToken = (session as unknown as { st?: string }).st;
  if (!rawToken) return null;

  return validateDbSession(rawToken);
});

export async function getRequestMeta(): Promise<RequestMeta> {
  const hdrs = await headers();
  return {
    ipAddress: getClientIp(hdrs),
    userAgent: getUserAgent(hdrs),
  };
}

export async function requireUser(options?: {
  allowMustChangePassword?: boolean;
}): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword && !options?.allowMustChangePassword) {
    redirect("/settings/profile?forcePasswordChange=1");
  }
  return user;
}

export async function requirePagePermission(
  resource: Resource,
  action: Action,
): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasGrant(user.role, resource, action)) {
    const meta = await getRequestMeta();
    await writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "authz.denied",
      outcome: "DENIED",
      entityType: resource,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { requiredPermission: `${resource}:${action}` },
    });
    redirect("/forbidden");
  }
  return user;
}

export async function requireApiUser(
  request: Request,
  options?: { allowMustChangePassword?: boolean; skipOriginCheck?: boolean },
): Promise<{ user: SessionUser; meta: RequestMeta }> {
  if (!options?.skipOriginCheck && !verifyRequestOrigin(request)) {
    throw new ForbiddenError("Cross-origin request rejected.");
  }
  const user = await getCurrentUser();
  if (!user) {
    throw new UnauthorizedError();
  }
  if (user.mustChangePassword && !options?.allowMustChangePassword) {
    throw new ForbiddenError("You must change your password before continuing.");
  }
  const meta: RequestMeta = {
    ipAddress: getClientIp(request.headers),
    userAgent: getUserAgent(request.headers),
  };
  return { user, meta };
}

export async function requireApiPermission(
  request: Request,
  resource: Resource,
  action: Action,
  options?: { allowMustChangePassword?: boolean; entityId?: string | null },
): Promise<{ user: SessionUser; meta: RequestMeta }> {
  const { user, meta } = await requireApiUser(request, options);
  await assertPermission(user, resource, action, {
    ...meta,
    entityId: options?.entityId,
  });
  return { user, meta };
}
