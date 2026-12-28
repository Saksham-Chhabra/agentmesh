import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ValidatedSession } from "@agentmesh/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  publicSiteUrl: string;
  corsAllowedOrigins: string[];
  sessionCookieName: string;
  sessionTtlHours: number;
  cookieSecure: boolean;
  databasePath: string;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  authRateLimitMax: number;
  seedAdminEmail?: string;
  seedAdminPassword?: string;
  seedAdminName?: string;
  env: NodeJS.ProcessEnv;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? "development";
  const corsRaw = env.CORS_ALLOWED_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173";
  const corsAllowedOrigins = corsRaw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv,
    host: env.API_HOST ?? "127.0.0.1",
    port: Number(env.API_PORT ?? 4000),
    publicSiteUrl: env.PUBLIC_SITE_URL ?? "http://localhost:4000",
    corsAllowedOrigins,
    sessionCookieName: env.SESSION_COOKIE_NAME ?? "agentmesh_session",
    sessionTtlHours: Number(env.SESSION_TTL_HOURS ?? 168),
    cookieSecure: env.COOKIE_SECURE === "true" || nodeEnv === "production",
    databasePath:
      env.DATABASE_PATH === ":memory:"
        ? ":memory:"
        : env.DATABASE_PATH
          ? path.resolve(REPO_ROOT, env.DATABASE_PATH)
          : path.resolve(REPO_ROOT, "data/agentmesh.sqlite"),
    rateLimitMax: Number(env.RATE_LIMIT_MAX ?? 120),
    rateLimitWindowMs: Number(env.RATE_LIMIT_WINDOW_MS ?? 60_000),
    authRateLimitMax: Number(env.AUTH_RATE_LIMIT_MAX ?? 20),
    seedAdminEmail: env.SEED_ADMIN_EMAIL?.trim() || undefined,
    seedAdminPassword: env.SEED_ADMIN_PASSWORD || undefined,
    seedAdminName: env.SEED_ADMIN_NAME?.trim() || "Platform Admin",
    env,
  };
}

declare module "fastify" {
  interface FastifyRequest {
    authSession: ValidatedSession | null;
    rawSessionToken: string | null;
  }
}
