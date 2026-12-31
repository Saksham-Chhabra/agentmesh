import { DurableObject } from "cloudflare:workers";

interface Env {
  ASSETS: Fetcher;
  API_CONTAINER: DurableObjectNamespace<AgentMeshApiContainer>;
  NODE_ENV?: string;
  PUBLIC_SITE_URL?: string;
  WEB_APP_URL?: string;
  HOSTED_RUNTIME_URL?: string;
  CORS_ALLOWED_ORIGINS?: string;
  COOKIE_SECURE?: string;
  MONGODB_URI?: string;
  MONGODB_DB_NAME?: string;
  PAYMENT_MODE?: string;
  PAYMENT_PROVIDER?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  MAIL_PROVIDER?: string;
  MAIL_FROM?: string;
  RESEND_API_KEY?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_SECURE?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL_ID?: string;
  OSS_120B_API_KEY?: string;
  OSS_120B_BASE_URL?: string;
  OSS_120B_MODEL_ID?: string;
  ALLOW_DEV_SEED?: string;
  DEV_SEED_PASSWORD?: string;
  SEED_ADMIN_EMAIL?: string;
  SEED_ADMIN_PASSWORD?: string;
  SEED_ADMIN_NAME?: string;
}

const CONTAINER_PORT = 4000;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;

function pickEnv(env: Env): Record<string, string> {
  const keys: Array<keyof Env> = [
    "NODE_ENV",
    "PUBLIC_SITE_URL",
    "WEB_APP_URL",
    "HOSTED_RUNTIME_URL",
    "CORS_ALLOWED_ORIGINS",
    "COOKIE_SECURE",
    "MONGODB_URI",
    "MONGODB_DB_NAME",
    "PAYMENT_MODE",
    "PAYMENT_PROVIDER",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "MAIL_PROVIDER",
    "MAIL_FROM",
    "RESEND_API_KEY",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASS",
    "DEEPSEEK_API_KEY",
    "DEEPSEEK_BASE_URL",
    "DEEPSEEK_MODEL_ID",
    "OSS_120B_API_KEY",
    "OSS_120B_BASE_URL",
    "OSS_120B_MODEL_ID",
    "ALLOW_DEV_SEED",
    "DEV_SEED_PASSWORD",
    "SEED_ADMIN_EMAIL",
    "SEED_ADMIN_PASSWORD",
    "SEED_ADMIN_NAME",
  ];
  const out: Record<string, string> = {
    API_HOST: "0.0.0.0",
    API_PORT: String(CONTAINER_PORT),
  };
  for (const key of keys) {
    const val = env[key];
    if (typeof val === "string" && val.length > 0) {
      out[key] = val;
    }
  }
  return out;
}

export class AgentMeshApiContainer extends DurableObject<Env> {
  private starting: Promise<void> | undefined;
  private monitoring: Promise<void> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const container = ctx.container;
    if (container?.running) {
      void ctx.blockConcurrencyWhile(() =>
        container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS),
      );
      this.observeExit();
    }
  }

  override async fetch(request: Request): Promise<Response> {
    if (!this.env.MONGODB_URI) {
      console.error(
        JSON.stringify({
          service: "agentmesh-api",
          event: "missing_secret",
          secret: "MONGODB_URI",
        }),
      );
      return Response.json(
        {
          error: "DATABASE_UNAVAILABLE",
          message: "Service database is not configured yet. Please contact the platform administrator.",
        },
        { status: 503 },
      );
    }

    this.starting ??= this.startAndWaitForPort().finally(() => {
      this.starting = undefined;
    });
    await this.starting;

    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = "container";
    const forwarded = new Request(url, request);
    forwarded.headers.delete("host");
    return this.ctx.container!.getTcpPort(CONTAINER_PORT).fetch(forwarded);
  }

  private async startAndWaitForPort(): Promise<void> {
    const container = this.ctx.container!;
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "lite",
        enableInternet: true,
        env: pickEnv(this.env),
      });
    }
    this.observeExit();
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);

    const port = container.getTcpPort(CONTAINER_PORT);
    let lastError: unknown;
    for (let attempt = 0; attempt < 90; attempt++) {
      try {
        const res = await port.fetch("http://container/health", {
          signal: AbortSignal.timeout(1500),
        });
        await res.body?.cancel();
        if (res.ok) return;
        lastError = new Error(`Health check returned ${res.status}`);
      } catch (err) {
        lastError = err;
      }
      await scheduler.wait(500);
    }
    throw new Error("AgentMesh API container did not become ready on port 4000", {
      cause: lastError,
    });
  }

  private observeExit(): void {
    if (this.monitoring || !this.ctx.container) return;
    this.monitoring = this.ctx.container
      .monitor()
      .then(() => console.log(JSON.stringify({ service: "agentmesh-api", event: "container_exit" })))
      .catch((err) =>
        console.error(JSON.stringify({ service: "agentmesh-api", event: "container_error", error: String(err) })),
      )
      .finally(() => {
        this.monitoring = undefined;
      });
    this.ctx.waitUntil(this.monitoring);
  }
}

function isBackendPath(pathname: string): boolean {
  return (
    pathname === "/health" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/networks/")
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (isBackendPath(url.pathname)) {
      return env.API_CONTAINER.getByName("primary").fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
