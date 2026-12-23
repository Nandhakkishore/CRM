import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { logger } from "@/lib/logger";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required.") {
    super(message, 401, "UNAUTHORIZED");
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super(message, 403, "FORBIDDEN");
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Record not found.") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ConflictError extends AppError {
  constructor(message = "This action conflicts with the current record state.") {
    super(message, 409, "CONFLICT");
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Invalid request.", fieldErrors?: Record<string, string[]>) {
    super(message, 400, "BAD_REQUEST", fieldErrors);
  }
}

export class RateLimitError extends AppError {
  constructor(public readonly retryAfterSeconds: number) {
    super("Too many attempts. Please try again later.", 429, "RATE_LIMITED");
  }
}

export function privateJsonResponse(
  body: unknown,
  init?: ResponseInit,
): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "private, no-store, max-age=0");
  headers.set("Pragma", "no-cache");
  return NextResponse.json(body, { ...init, headers });
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof RateLimitError) {
    return privateJsonResponse(
      { error: err.message, code: err.code, retryAfterSeconds: err.retryAfterSeconds },
      {
        status: err.statusCode,
        headers: { "Retry-After": String(err.retryAfterSeconds) },
      },
    );
  }

  if (err instanceof AppError) {
    return privateJsonResponse(
      {
        error: err.message,
        code: err.code,
        ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
      },
      { status: err.statusCode },
    );
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
      fieldErrors[key] = [...(fieldErrors[key] ?? []), issue.message];
    }
    return privateJsonResponse(
      {
        error: "Please fix the highlighted errors and try again.",
        code: "VALIDATION_ERROR",
        fieldErrors,
      },
      { status: 400 },
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return privateJsonResponse(
        { error: "A conflicting record already exists.", code: "CONFLICT" },
        { status: 409 },
      );
    }
    if (err.code === "P2025") {
      return privateJsonResponse(
        { error: "Record not found.", code: "NOT_FOUND" },
        { status: 404 },
      );
    }
  }

  logger.error("Unhandled API error", { error: err });
  return privateJsonResponse(
    { error: "An unexpected error occurred.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}
