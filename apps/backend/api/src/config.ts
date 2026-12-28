import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ValidatedSession } from "@agentmesh/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");

export type MailProviderMode = "dev_outbox" | "resend" | "disabled";
export type PaymentMode = "simulated" | "stripe" | "unavailable";

export interface AppConfig {
  nodeEnv: string;
  appMode: "development" | "production";
  host: string;
  port: number;
  publicSiteUrl: string;
  webAppUrl: string;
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
  allowDevSeed: boolean;
  devSeedPassword: string;
  mailProvider: MailProviderMode;
  mailFrom: string;
  resendApiKey?: string;
  paymentProvider: "stripe" | null;
  paymentMode: PaymentMode;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  stripeSuccessUrl: string;
  stripeCancelUrl: string;
  creditPriceUsdCents: number;
  allowDevPaymentBypass: boolean;
  env: NodeJS.ProcessEnv;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? "development";
  const isProd = nodeEnv === "production";
  const appMode: "development" | "production" = isProd ? "production" : "development";

  const corsRaw = env.CORS_ALLOWED_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173";
  const corsAllowedOrigins = corsRaw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const webAppUrl = (env.WEB_APP_URL ?? corsAllowedOrigins[0] ?? "http://localhost:5173").replace(/\/+$/, "");

  const resendApiKey = env.RESEND_API_KEY?.trim() || undefined;
  const rawMailProvider = env.MAIL_PROVIDER?.trim().toLowerCase();
  let mailProvider: MailProviderMode;
  if (rawMailProvider === "resend") {
    mailProvider = resendApiKey ? "resend" : "disabled";
  } else if (rawMailProvider === "dev_outbox" && !isProd) {
    mailProvider = "dev_outbox";
  } else if (rawMailProvider === "disabled") {
    mailProvider = "disabled";
  } else if (resendApiKey) {
    mailProvider = "resend";
  } else {
    // In production, never silently capture emails in a dev outbox.
    mailProvider = isProd ? "disabled" : "dev_outbox";
  }

  const rawPaymentProvider = env.PAYMENT_PROVIDER?.trim().toLowerCase() || "";
  const stripeSecretKey = env.STRIPE_SECRET_KEY?.trim() || undefined;
  const stripeWebhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim() || undefined;
  const paymentProvider: "stripe" | null =
    rawPaymentProvider === "stripe" || (!rawPaymentProvider && Boolean(stripeSecretKey))
      ? "stripe"
      : null;

  const rawPaymentMode = env.PAYMENT_MODE?.trim().toLowerCase() || "";
  const paymentMode: PaymentMode =
    !isProd && rawPaymentMode === "simulated"
      ? "simulated"
      : paymentProvider === "stripe" && Boolean(stripeSecretKey)
        ? "stripe"
        : "unavailable";

  const creditPriceRaw = Number(env.CREDIT_PRICE_USD_CENTS ?? 100);
  const creditPriceUsdCents =
    Number.isFinite(creditPriceRaw) && creditPriceRaw >= 10 && Number.isInteger(creditPriceRaw)
      ? creditPriceRaw
      : 100;

  return {
    nodeEnv,
    appMode,
    host: env.API_HOST ?? "127.0.0.1",
    port: Number(env.API_PORT ?? 4000),
    publicSiteUrl: env.PUBLIC_SITE_URL ?? "http://localhost:4000",
    webAppUrl,
    corsAllowedOrigins,
    sessionCookieName: env.SESSION_COOKIE_NAME ?? "agentmesh_session",
    sessionTtlHours: Number(env.SESSION_TTL_HOURS ?? 168),
    cookieSecure: env.COOKIE_SECURE === "true" || isProd,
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
    allowDevSeed: !isProd && env.ALLOW_DEV_SEED === "true",
    devSeedPassword: env.DEV_SEED_PASSWORD || "DevPass1234!",
    mailProvider,
    mailFrom: env.MAIL_FROM?.trim() || "AgentMesh <no-reply@agentmesh.local>",
    resendApiKey,
    paymentProvider,
    paymentMode,
    stripeSecretKey,
    stripeWebhookSecret,
    stripeSuccessUrl:
      env.STRIPE_SUCCESS_URL?.trim() || `${webAppUrl}/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    stripeCancelUrl: env.STRIPE_CANCEL_URL?.trim() || `${webAppUrl}/billing?checkout=canceled`,
    creditPriceUsdCents,
    allowDevPaymentBypass: !isProd && env.ALLOW_DEV_PAYMENT_BYPASS === "true",
    env,
  };
}

declare module "fastify" {
  interface FastifyRequest {
    authSession: ValidatedSession | null;
    rawSessionToken: string | null;
    rawBody?: Buffer;
  }
}
