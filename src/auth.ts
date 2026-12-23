import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getEnv, shouldUseSecureCookie } from "@/lib/env";
import { normalizeEmail } from "@/lib/normalize";
import { writeAuditLog } from "@/lib/audit";
import { verifyDummyPassword, verifyPassword } from "@/lib/security/password";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/security/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/security/request";
import {
  createDbSession,
  revokeDbSessionById,
} from "@/lib/security/session";

class RateLimitedLoginError extends CredentialsSignin {
  override code = "rate_limited";
}

const loginCredentialsSchema = z.object({
  email: z.string().trim().min(1).max(255).email(),
  password: z.string().min(1).max(128),
});

const env = getEnv();
const useSecureCookie = shouldUseSecureCookie();
const sessionCookieName = useSecureCookie
  ? "__Host-crm.session-token"
  : "crm.session-token";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: env.AUTH_SECRET,
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: env.SESSION_MAX_AGE_SECONDS,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  cookies: {
    sessionToken: {
      name: sessionCookieName,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: useSecureCookie,
        maxAge: env.SESSION_MAX_AGE_SECONDS,
      },
    },
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = loginCredentialsSchema.safeParse(credentials);
        const headers = request?.headers ?? new Headers();
        const ipAddress = getClientIp(headers);
        const userAgent = getUserAgent(headers);

        if (!parsed.success) {
          return null;
        }

        const emailNormalized = normalizeEmail(parsed.data.email);
        const rateLimit = await checkLoginRateLimit(emailNormalized, ipAddress);
        if (!rateLimit.allowed) {
          await writeAuditLog({
            actorEmail: emailNormalized,
            action: "auth.login.rate_limited",
            outcome: "DENIED",
            entityType: "auth",
            ipAddress,
            userAgent,
            metadata: { retryAfterSeconds: rateLimit.retryAfterSeconds },
          });
          throw new RateLimitedLoginError();
        }

        const user = await prisma.user.findFirst({
          where: { emailNormalized, deletedAt: null },
          select: {
            id: true,
            name: true,
            email: true,
            emailNormalized: true,
            passwordHash: true,
            isActive: true,
            sessionVersion: true,
            role: { select: { key: true } },
          },
        });

        if (!user) {
          await verifyDummyPassword(parsed.data.password);
          await recordLoginFailure(emailNormalized, ipAddress);
          await writeAuditLog({
            actorEmail: emailNormalized,
            action: "auth.login.failed",
            outcome: "FAILURE",
            entityType: "auth",
            ipAddress,
            userAgent,
          });
          return null;
        }

        const passwordOk = await verifyPassword(user.passwordHash, parsed.data.password);
        if (!passwordOk || !user.isActive) {
          await recordLoginFailure(emailNormalized, ipAddress);
          await writeAuditLog({
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role.key,
            action: user.isActive ? "auth.login.failed" : "auth.login.disabled",
            outcome: "FAILURE",
            entityType: "user",
            entityId: user.id,
            ipAddress,
            userAgent,
          });
          return null;
        }

        await clearLoginFailures(emailNormalized, ipAddress);

        const dbSession = await createDbSession({
          userId: user.id,
          sessionVersion: user.sessionVersion,
          ipAddress,
          userAgent,
        });

        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });

        await writeAuditLog({
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role.key,
          action: "auth.login.success",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: user.id,
          ipAddress,
          userAgent,
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role.key,
          sessionId: dbSession.sessionId,
          sessionToken: dbSession.rawToken,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as {
          id?: string;
          role?: string;
          sessionId?: string;
          sessionToken?: string;
        };
        token.uid = u.id;
        token.sid = u.sessionId;
        token.st = u.sessionToken;
        token.role = u.role;
      }
      return token;
    },
    async session({ session, token }) {
      // Minimal metadata passed through; authoritative DB validation happens in getCurrentUser()
      if (session.user && typeof token.uid === "string") {
        session.user.id = token.uid;
      }
      (session as unknown as { sid?: string; st?: string }).sid =
        typeof token.sid === "string" ? token.sid : undefined;
      (session as unknown as { sid?: string; st?: string }).st =
        typeof token.st === "string" ? token.st : undefined;
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token) {
        const sid = typeof message.token.sid === "string" ? message.token.sid : null;
        const uid = typeof message.token.uid === "string" ? message.token.uid : null;
        const role = typeof message.token.role === "string" ? message.token.role : null;
        const email = typeof message.token.email === "string" ? message.token.email : null;
        if (sid) {
          await revokeDbSessionById(sid);
        }
        await writeAuditLog({
          actorId: uid,
          actorEmail: email,
          actorRole: role,
          action: "auth.logout",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: uid,
        });
      }
    },
  },
});

export { sessionCookieName };
