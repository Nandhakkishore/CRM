import { getEnv } from "@/lib/env";

export function getClientIp(headers: Headers): string {
  const trustProxy = getEnv().TRUST_PROXY;
  if (trustProxy) {
    const forwarded = headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const realIp = headers.get("x-real-ip")?.trim();
    if (realIp) return realIp.slice(0, 64);
  }
  return "127.0.0.1";
}

export function getUserAgent(headers: Headers): string {
  return (headers.get("user-agent") ?? "unknown").slice(0, 255);
}

/**
 * Verifies Origin / Referer on state-changing API requests to protect against CSRF
 * in addition to SameSite=Lax cookies.
 */
export function verifyRequestOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const expectedOrigins = new Set<string>();
  try {
    expectedOrigins.add(new URL(getEnv().APP_URL).origin);
  } catch {
    // ignore invalid env
  }

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto") ??
    (getEnv().APP_URL.startsWith("https://") ? "https" : "http");
  if (host) {
    expectedOrigins.add(`${proto}://${host}`);
  }

  const origin = request.headers.get("origin");
  if (origin) {
    return expectedOrigins.has(origin);
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return expectedOrigins.has(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  // Reject mutating browser requests that omit both Origin and Referer when cookies are present
  const hasCookie = request.headers.has("cookie");
  return !hasCookie;
}
