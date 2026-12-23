import { prisma } from "@/lib/db";
import { sha256Hex } from "@/lib/security/tokens";

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS_PER_ACCOUNT_IP = 5;
const MAX_ATTEMPTS_PER_IP = 20;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

function accountIpKey(emailNormalized: string, ip: string): string {
  return `login:acct_ip:${sha256Hex(`${emailNormalized}|${ip}`)}`;
}

function ipKey(ip: string): string {
  return `login:ip:${sha256Hex(ip)}`;
}

async function isBucketBlocked(key: string, maxCount: number): Promise<RateLimitResult> {
  const now = new Date();
  const bucket = await prisma.rateLimitBucket.findUnique({ where: { key } });
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.count >= maxCount) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((bucket.resetAt.getTime() - now.getTime()) / 1000),
    );
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

async function incrementBucket(key: string, windowMs = WINDOW_MS): Promise<void> {
  const now = new Date();
  const nextReset = new Date(now.getTime() + windowMs);

  // Parameterized atomic upsert (no string interpolation)
  await prisma.$executeRaw`
    INSERT INTO rate_limit_buckets ("key", "count", "reset_at")
    VALUES (${key}, 1, ${nextReset})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN rate_limit_buckets."reset_at" <= ${now} THEN 1
        ELSE rate_limit_buckets."count" + 1
      END,
      "reset_at" = CASE
        WHEN rate_limit_buckets."reset_at" <= ${now} THEN ${nextReset}
        ELSE rate_limit_buckets."reset_at"
      END
  `;
}

export async function checkLoginRateLimit(
  emailNormalized: string,
  ip: string,
): Promise<RateLimitResult> {
  const acctCheck = await isBucketBlocked(
    accountIpKey(emailNormalized, ip),
    MAX_ATTEMPTS_PER_ACCOUNT_IP,
  );
  if (!acctCheck.allowed) return acctCheck;

  return isBucketBlocked(ipKey(ip), MAX_ATTEMPTS_PER_IP);
}

export async function recordLoginFailure(
  emailNormalized: string,
  ip: string,
): Promise<void> {
  await Promise.all([
    incrementBucket(accountIpKey(emailNormalized, ip)),
    incrementBucket(ipKey(ip)),
  ]);
}

export async function clearLoginFailures(
  emailNormalized: string,
  ip: string,
): Promise<void> {
  await prisma.rateLimitBucket.deleteMany({
    where: { key: accountIpKey(emailNormalized, ip) },
  });
}

export async function cleanupExpiredRateLimits(): Promise<number> {
  const result = await prisma.rateLimitBucket.deleteMany({
    where: { resetAt: { lt: new Date() } },
  });
  return result.count;
}
