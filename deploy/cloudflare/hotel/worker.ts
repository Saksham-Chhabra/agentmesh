import { DurableObject } from "cloudflare:workers";

interface Env {
  ASSETS: Fetcher;
  APP_CONTAINER: DurableObjectNamespace<StayFinderContainer>;
  HOTEL_PUBLIC_ORIGIN?: string;
  RESTAURANT_ORIGIN?: string;
  AGENTMESH_RUNTIME_URL?: string;
  AGENTMESH_NETWORK_SLUG?: string;
  AGENTMESH_API_KEY?: string;
  MONGODB_URI?: string;
}

const CONTAINER_PORT = 6102;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;

function pickEnv(env: Env): Record<string, string> {
  const out: Record<string, string> = {
    HOTEL_HOST: "0.0.0.0",
    HOTEL_PORT: String(CONTAINER_PORT),
  };
  for (const key of [
    "HOTEL_PUBLIC_ORIGIN",
    "RESTAURANT_ORIGIN",
    "AGENTMESH_RUNTIME_URL",
    "AGENTMESH_NETWORK_SLUG",
    "AGENTMESH_API_KEY",
    "MONGODB_URI",
  ] as const) {
    const val = env[key];
    if (typeof val === "string" && val.length > 0) out[key] = val;
  }
  return out;
}

export class StayFinderContainer extends DurableObject<Env> {
  private starting: Promise<void> | undefined;
  private monitoring: Promise<void> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() =>
        ctx.container!.setInactivityTimeout(INACTIVITY_TIMEOUT_MS),
      );
      this.observeExit();
    }
  }

  override async fetch(request: Request): Promise<Response> {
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
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        const res = await port.fetch("http://container/api/health", {
          signal: AbortSignal.timeout(1500),
        });
        await res.body?.cancel();
        if (res.ok) return;
        lastError = new Error(`Health check returned ${res.status}`);
      } catch (err) {
        lastError = err;
      }
      await scheduler.wait(400);
    }
    throw new Error("StayFinder container did not become ready on port 6102", {
      cause: lastError,
    });
  }

  private observeExit(): void {
    if (this.monitoring || !this.ctx.container) return;
    this.monitoring = this.ctx.container
      .monitor()
      .then(() => console.log(JSON.stringify({ service: "agentmesh-stayfinder", event: "container_exit" })))
      .catch((err) =>
        console.error(JSON.stringify({ service: "agentmesh-stayfinder", event: "container_error", error: String(err) })),
      )
      .finally(() => {
        this.monitoring = undefined;
      });
    this.ctx.waitUntil(this.monitoring);
  }
}

function isBackendPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/.well-known/") ||
    pathname.startsWith("/networks/") ||
    pathname === "/mcp"
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (isBackendPath(url.pathname)) {
      return env.APP_CONTAINER.getByName("primary").fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
