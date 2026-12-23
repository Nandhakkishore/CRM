import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** Safely picks pagination parameters with strict upper bounds. */
export function parsePagination(
  pageRaw: string | string[] | null | undefined,
  pageSize = 25,
): { page: number; pageSize: number; skip: number } {
  const value = Array.isArray(pageRaw) ? pageRaw[0] : pageRaw;
  const parsed = Number.parseInt(value ?? "1", 10);
  const page = Number.isFinite(parsed) && parsed >= 1 && parsed <= 100_000 ? parsed : 1;
  const safeSize = Math.min(Math.max(pageSize, 1), 100);
  return {
    page,
    pageSize: safeSize,
    skip: (page - 1) * safeSize,
  };
}
