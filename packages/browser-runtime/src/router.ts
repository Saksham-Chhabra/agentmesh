import { redactSecrets } from "./security.js";
import type { CallerRouterConfig, RuntimeMessage, RuntimeToolCall } from "./types.js";

export interface OpenAiToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface RouterCallResult {
  content: string;
  toolCalls: RuntimeToolCall[];
  inputTokens: number;
  outputTokens: number;
}

function normalizeCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) return trimmed;
  return `${trimmed}/chat/completions`;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function safeParseJsonObject(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : { input: parsed };
  } catch {
    return { raw };
  }
}

/**
 * Calls the active caller's OpenAI-compatible chat completions endpoint.
 * Supports SSE streaming delta chunks AND tool calling natively in browsers & Node 22.
 * Never fabricates responses on failure.
 */
export async function callCallerRouter(input: {
  router: CallerRouterConfig;
  messages: RuntimeMessage[];
  tools: OpenAiToolDefinition[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onDelta?: (delta: string) => void;
}): Promise<RouterCallResult> {
  const fetchFn = input.fetchImpl ?? fetch;
  const endpoint = normalizeCompletionsUrl(input.router.baseUrl);
  const useStream = Boolean(input.router.stream);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(input.router.headers ?? {}),
  };
  if (input.router.apiKey?.trim()) {
    headers.Authorization = `Bearer ${input.router.apiKey.trim()}`;
  }

  const body: Record<string, unknown> = {
    model: input.router.modelId,
    messages: input.messages,
    stream: useStream,
    ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
    ...(input.maxTokens !== undefined ? { max_tokens: input.maxTokens } : {}),
    ...(input.tools.length > 0 ? { tools: input.tools, tool_choice: "auto" } : {}),
  };

  let res: Response;
  try {
    res = await fetchFn(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: input.signal,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error calling inference router.";
    throw new Error(
      `Failed to reach inference endpoint ${new URL(endpoint).origin}: ${redactSecrets(msg, [input.router.apiKey])}. ` +
        `Check CORS support, network connectivity, and endpoint URL.`,
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Inference router returned HTTP ${res.status}: ${redactSecrets(errText.slice(0, 300), [input.router.apiKey])}`,
    );
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (useStream && contentType.includes("text/event-stream") && res.body) {
    return parseSseStream(res.body, input.messages, input.onDelta);
  }

  // Non-streaming JSON response
  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id?: string;
          function?: { name?: string; arguments?: string };
        }>;
      };
    }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const msg = data.choices?.[0]?.message;
  const content = msg?.content ?? "";
  if (content && input.onDelta) input.onDelta(content);

  const toolCalls: RuntimeToolCall[] = (msg?.tool_calls ?? [])
    .filter((tc) => tc.function?.name)
    .map((tc, i) => ({
      id: tc.id ?? `call_${Date.now()}_${i}`,
      name: tc.function!.name!,
      arguments: safeParseJsonObject(tc.function!.arguments ?? "{}"),
    }));

  const inputTokens =
    data.usage?.prompt_tokens ??
    estimateTokens(input.messages.map((m) => m.content).join("\n"));
  const outputTokens =
    data.usage?.completion_tokens ??
    estimateTokens(content + JSON.stringify(toolCalls));

  return { content, toolCalls, inputTokens, outputTokens };
}

async function parseSseStream(
  body: ReadableStream<Uint8Array>,
  messages: RuntimeMessage[],
  onDelta?: (delta: string) => void,
): Promise<RouterCallResult> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  const toolAcc = new Map<number, { id: string; name: string; args: string }>();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const chunk = JSON.parse(payload) as {
          choices?: Array<{
            delta?: {
              content?: string;
              tool_calls?: Array<{
                index?: number;
                id?: string;
                function?: { name?: string; arguments?: string };
              }>;
            };
          }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };

        if (chunk.usage?.prompt_tokens !== undefined) inputTokens = chunk.usage.prompt_tokens;
        if (chunk.usage?.completion_tokens !== undefined) outputTokens = chunk.usage.completion_tokens;

        const delta = chunk.choices?.[0]?.delta;
        if (delta?.content) {
          content += delta.content;
          if (onDelta) onDelta(delta.content);
        }
        for (const tc of delta?.tool_calls ?? []) {
          const idx = tc.index ?? 0;
          const existing = toolAcc.get(idx) ?? { id: tc.id ?? `call_${idx}`, name: "", args: "" };
          if (tc.id) existing.id = tc.id;
          if (tc.function?.name) existing.name += tc.function.name;
          if (tc.function?.arguments) existing.args += tc.function.arguments;
          toolAcc.set(idx, existing);
        }
      } catch {
        // Skip malformed SSE keep-alive lines cleanly
      }
    }
  }

  const toolCalls: RuntimeToolCall[] = Array.from(toolAcc.values())
    .filter((t) => t.name)
    .map((t) => ({
      id: t.id,
      name: t.name,
      arguments: safeParseJsonObject(t.args),
    }));

  return {
    content,
    toolCalls,
    inputTokens: inputTokens ?? estimateTokens(messages.map((m) => m.content).join("\n")),
    outputTokens: outputTokens ?? estimateTokens(content + JSON.stringify(toolCalls)),
  };
}
