import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = new Set(["/login", "/forbidden"]);

function isStaticOrApiPath(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/") ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/images/")
  );
}

function hasSessionCookie(request: NextRequest): boolean {
  return (
    request.cookies.has("__Host-crm.session-token") ||
    request.cookies.has("crm.session-token")
  );
}

function buildCspHeader(nonce: string, isProd: boolean): string {
  const directives = [
    "default-src 'self'",
    // Strict nonce-based script policy (no unsafe-eval in production)
    isProd
      ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`
      : `script-src 'self' 'nonce-${nonce}' 'unsafe-eval' 'unsafe-inline'`,
    // Radix / Tailwind / Recharts apply inline styles dynamically
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProd && process.env.COOKIE_SECURE !== "false" ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const nonce = btoa(String.fromCharCode(...nonceBytes));
  const isProd = process.env.NODE_ENV === "production";
  const csp = buildCspHeader(nonce, isProd);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  // Fast unauthenticated redirect only; authoritative DB + RBAC validation runs in Node server layer
  if (!isStaticOrApiPath(pathname) && !PUBLIC_PATHS.has(pathname) && !hasSessionCookie(request)) {
    const loginUrl = new URL("/login", request.url);
    const redirectResponse = NextResponse.redirect(loginUrl);
    redirectResponse.headers.set("Content-Security-Policy", csp);
    redirectResponse.headers.set("Cache-Control", "private, no-store");
    return redirectResponse;
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);

  if (!pathname.startsWith("/_next/static")) {
    response.headers.set("Cache-Control", "private, no-store");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
