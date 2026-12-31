import { DurableObject } from "cloudflare:workers";

interface Env {
  RUNTIME_CONTAINER: DurableObjectNamespace<HostedRuntimeContainer>;
  NODE_ENV?: string;
  CORS_ALLOWED_ORIGINS?: string;
  MONGODB_URI?: string;
  MONGODB_DB_NAME?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL_ID?: string;
  OSS_120B_API_KEY?: string;
  OSS_120B_BASE_URL?: string;
  OSS_120B_MODEL_ID?: string;
  PLATFORM_MARGIN_MULTIPLIER?: string;
}

const CONTAINER_PORT = 4100;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;

function pickEnv(env: Env): Record<string, string> {
  const keys: Array<keyof Env> = [
    "NODE_ENV",
    "CORS_ALLOWED_ORIGINS",
    "MONGODB_URI",
    "MONGODB_DB_NAME",
    "DEEPSEEK_API_KEY",
    "DEEPSEEK_BASE_URL",
    "DEEPSEEK_MODEL_ID",
    "OSS_120B_API_KEY",
    "OSS_120B_BASE_URL",
    "OSS_120B_MODEL_ID",
    "PLATFORM_MARGIN_MULTIPLIER",
  ];
  const out: Record<string, string> = {
    HOSTED_RUNTIME_HOST: "0.0.0.0",
    HOSTED_RUNTIME_PORT: String(CONTAINER_PORT),
  };
  for (const key of keys) {
    const val = env[key];
    if (typeof val === "string" && val.length > 0) {
      out[key] = val;
    }
  }
  return out;
}

export class HostedRuntimeContainer extends DurableObject<Env> {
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
          service: "agentmesh-runtime",
          event: "missing_secret",
          secret: "MONGODB_URI",
        }),
      );
      return Response.json(
        {
          error: "DATABASE_UNAVAILABLE",
          message: "Hosted runtime database is not configured yet. Please contact the platform administrator.",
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
    throw new Error("Hosted Runtime container did not become ready on port 4100", {
      cause: lastError,
    });
  }

  private observeExit(): void {
    if (this.monitoring || !this.ctx.container) return;
    this.monitoring = this.ctx.container
      .monitor()
      .then(() => console.log(JSON.stringify({ service: "agentmesh-runtime", event: "container_exit" })))
      .catch((err) =>
        console.error(JSON.stringify({ service: "agentmesh-runtime", event: "container_error", error: String(err) })),
      )
      .finally(() => {
        this.monitoring = undefined;
      });
    this.ctx.waitUntil(this.monitoring);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return env.RUNTIME_CONTAINER.getByName("primary").fetch(request);
  },
} satisfies ExportedHandler<Env>;
