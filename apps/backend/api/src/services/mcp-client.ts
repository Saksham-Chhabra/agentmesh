export interface DiscoveredMcpTool {
  name: string;
  description: string;
  isWriteOperation?: boolean;
  inputSchema: Record<string, unknown>;
}

const BLOCKED_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata.internal",
]);

function validateMcpUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("MCP endpoint must use https:// or http://.");
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host) || host.startsWith("169.254.")) {
    throw new Error("Access to link-local metadata endpoints is blocked.");
  }
  return parsed;
}

function buildAuthHeaders(
  authMode: "none" | "bearer_env" | "oauth" | "custom_header",
  authEnvRef: string | null | undefined,
  env: NodeJS.ProcessEnv,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (authMode === "bearer_env" && authEnvRef) {
    const token = env[authEnvRef]?.trim();
    if (!token) {
      throw new Error(`Server environment variable "${authEnvRef}" is not set.`);
    }
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseJsonRpcResponse(res: Response): Promise<Record<string, unknown>> {
  const ct = res.headers.get("content-type") ?? "";
  const text = await res.text();
  if (ct.includes("text/event-stream")) {
    const dataLine = text
      .split(/\r?\n/)
      .find((line) => line.startsWith("data:") && line.slice(5).trim().startsWith("{"));
    if (!dataLine) {
      throw new Error("MCP SSE stream did not contain a JSON-RPC result payload.");
    }
    return JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
  }
  return JSON.parse(text || "{}") as Record<string, unknown>;
}

export async function discoverMcpTools(input: {
  endpointUrl: string;
  authMode: "none" | "bearer_env" | "oauth" | "custom_header";
  authEnvRef?: string | null;
  env: NodeJS.ProcessEnv;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<DiscoveredMcpTool[]> {
  const url = validateMcpUrl(input.endpointUrl);
  const headers = buildAuthHeaders(input.authMode, input.authEnvRef, input.env);
  const fetchFn = input.fetchImpl ?? fetch;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 12_000);
  try {
    const res = await fetchFn(url.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`MCP server returned HTTP ${res.status} on tools/list.`);
    }
    const payload = await parseJsonRpcResponse(res);
    if (payload.error && typeof payload.error === "object") {
      const errObj = payload.error as { message?: string };
      throw new Error(errObj.message || "MCP tools/list returned an error.");
    }
    const result = (payload.result ?? {}) as { tools?: Array<Record<string, unknown>> };
    const tools = Array.isArray(result.tools) ? result.tools : [];
    return tools
      .filter((t) => typeof t.name === "string" && t.name.trim().length > 0)
      .map((t) => ({
        name: String(t.name),
        description: typeof t.description === "string" ? t.description : "",
        ...(typeof t.isWriteOperation === "boolean" ? { isWriteOperation: t.isWriteOperation } : {}),
        inputSchema:
          t.inputSchema && typeof t.inputSchema === "object"
            ? (t.inputSchema as Record<string, unknown>)
            : { type: "object", properties: {} },
      }));
  } finally {
    clearTimeout(timer);
  }
}

export async function invokeMcpTool(input: {
  endpointUrl: string;
  authMode: "none" | "bearer_env" | "oauth" | "custom_header";
  authEnvRef?: string | null;
  approvedTools: string[];
  requiresWriteConfirmation: boolean;
  toolName: string;
  args: Record<string, unknown>;
  isWriteOperation: boolean;
  writeConfirmed: boolean;
  idempotencyKey?: string;
  env: NodeJS.ProcessEnv;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; result: unknown }> {
  if (input.approvedTools.length > 0 && !input.approvedTools.includes(input.toolName)) {
    throw new Error(`Tool "${input.toolName}" is not in the approved tools allowlist.`);
  }
  if (input.isWriteOperation && input.requiresWriteConfirmation && !input.writeConfirmed) {
    throw new Error("Write operation requires explicit user confirmation.");
  }
  if (input.isWriteOperation && !input.idempotencyKey?.trim()) {
    throw new Error("Write operation requires an idempotencyKey to prevent duplicate side effects.");
  }

  const url = validateMcpUrl(input.endpointUrl);
  const headers = buildAuthHeaders(input.authMode, input.authEnvRef, input.env);
  if (input.idempotencyKey) {
    headers["Idempotency-Key"] = input.idempotencyKey;
  }
  const fetchFn = input.fetchImpl ?? fetch;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 20_000);
  try {
    const res = await fetchFn(url.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: input.toolName,
          arguments: input.args,
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`MCP server returned HTTP ${res.status} on tools/call.`);
    }
    const payload = await parseJsonRpcResponse(res);
    if (payload.error && typeof payload.error === "object") {
      const errObj = payload.error as { message?: string };
      throw new Error(errObj.message || "MCP tools/call returned an error.");
    }
    return { ok: true, result: payload.result ?? null };
  } finally {
    clearTimeout(timer);
  }
}
