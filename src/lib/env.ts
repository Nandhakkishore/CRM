import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_URL: z.string().url("APP_URL must be a valid URL").default("http://localhost:3000"),
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET must be at least 32 characters long"),
  SESSION_MAX_AGE_SECONDS: z.coerce.number().int().min(300).max(2_592_000).default(604_800),
  SESSION_IDLE_TIMEOUT_SECONDS: z.coerce.number().int().min(300).max(604_800).default(86_400),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  TRUST_PROXY: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  APP_TIMEZONE: z.string().default("Asia/Kolkata"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function shouldUseSecureCookie(): boolean {
  const env = getEnv();
  if (process.env.COOKIE_SECURE === "false") {
    // Allow explicit override only when APP_URL is loopback HTTP (local testing)
    const isLocalhost =
      env.APP_URL.startsWith("http://localhost") ||
      env.APP_URL.startsWith("http://127.0.0.1");
    if (isLocalhost) return false;
  }
  if (env.COOKIE_SECURE) return true;
  return env.NODE_ENV === "production" || env.APP_URL.startsWith("https://");
}
