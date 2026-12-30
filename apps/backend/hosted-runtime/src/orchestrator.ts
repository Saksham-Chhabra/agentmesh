import {
  AgentManifestSchema,
  LinksManifestSchema,
  type LinksManifest,
  type ResolvedNetwork,
} from "@agentmesh/shared";

export interface HostedTraceEntry {
  type: "sub_agent" | "peer_wwaw" | "peer_hosted" | "mcp_tool" | "budget_limit" | "error";
  from: string;
  to: string;
  depth: number;
  status: "ok" | "denied" | "error" | "limit";
  inputTokens?: number;
  outputTokens?: number;
  summary: string;
}

export interface HostedDelegatedPeer {
  networkId: string;
  slug: string;
  ownerUserId: string;
  pricingMode: "free_local" | "per_execution" | "subscription";
  priceMicrocredits: number;
  inputTokens: number;
  outputTokens: number;
}

export interface HostedPeerNetworkLookup {
  findPublishedBySlug: (slug: string) => Promise<{
    id: string;
    slug: string;
    ownerUserId: string;
    visibility: "public" | "discoverable" | "private";
    pricingMode: "free_local" | "per_execution" | "subscription";
    priceMicrocredits: number;
    latestPublishedVersion: string;
    resolvedNetwork: ResolvedNetwork;
    links: LinksManifest | null;
  } | null> | {
    id: string;
    slug: string;
    ownerUserId: string;
    visibility: "public" | "discoverable" | "private";
    pricingMode: "free_local" | "per_execution" | "subscription";
    priceMicrocredits: number;
    latestPublishedVersion: string;
    resolvedNetwork: ResolvedNetwork;
    links: LinksManifest | null;
  } | null;
  canCallerExecute: (networkId: string, ownerUserId: string, visibility: "public" | "discoverable" | "private") => Promise<boolean> | boolean;
}

export interface OrchestratorInput {
  rootSlug: string;
  resolvedNet: ResolvedNetwork;
  links: LinksManifest | null;
  userInput: string;
  provider: {
    baseUrl: string;
    apiKey: string;
    modelId: string;
  };
  maxOutputTokens: number;
  maxSteps: number;
  maxDelegationDepth: number;
  maxTotalTokens: number;
  timeoutMs: number;
  nodeEnv: string;
  fetchImpl: typeof fetch;
  peerLookup: HostedPeerNetworkLookup;
}

export interface OrchestratorResult {
  output: string;
  inputTokens: number;
  outputTokens: number;
  toolCalls: number;
  trace: HostedTraceEntry[];
  delegatedPeers: HostedDelegatedPeer[];
}

interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

interface OpenAiToolDef {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

function isSafePeerUrl(rawUrl: string, nodeEnv: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  if (nodeEnv === "production" && parsed.protocol !== "https:") return false;

  const host = parsed.hostname.toLowerCase();
  if (
    host === "metadata.google.internal" ||
    host === "metadata.internal" ||
    host.startsWith("169.254.")
  ) {
    return false;
  }
  if (nodeEnv === "production") {
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
  }
  return true;
}

function buildAgentTools(
  agent: ResolvedNetwork["tools"][number],
  network: ResolvedNetwork,
  links: LinksManifest | null,
): OpenAiToolDef[] {
  const defs: OpenAiToolDef[] = [];
  const subAgentsByName = new Map(network.tools.map((t) => [t.name, t]));
  const seen = new Set<string>();

  for (const ref of agent.tools ?? []) {
    if (ref.startsWith("peer:")) {
      const alias = ref.slice("peer:".length);
      const toolName = `peer__${alias}`;
      if (seen.has(toolName)) continue;
      seen.add(toolName);
      const peer = links?.peers[alias];
      defs.push({
        type: "function",
        function: {
          name: toolName,
          description: peer?.description || `Delegate a scoped task to linked peer agent "${alias}".`,
          parameters: {
            type: "object",
            properties: {
              task: { type: "string", description: "Scoped task prompt for the peer agent (no secrets)." },
            },
            required: ["task"],
          },
        },
      });
    } else if (ref !== agent.name && subAgentsByName.has(ref)) {
      const target = subAgentsByName.get(ref)!;
      const toolName = `agent__${ref}`;
      if (seen.has(toolName)) continue;
      seen.add(toolName);
      defs.push({
        type: "function",
        function: {
          name: toolName,
          description: target.function?.description || `Delegate a subtask to specialist agent "${ref}".`,
          parameters: {
            type: "object",
            properties: {
              task: { type: "string", description: "Clear subtask for the specialist agent." },
            },
            required: ["task"],
          },
        },
      });
    }
  }
  return defs;
}

interface McpBinding {
  alias: string;
  url: string;
  toolName: string;
  isWrite: boolean;
  allowWrites: boolean;
}

interface McpToolMeta {
  name?: string;
  description?: string;
  isWriteOperation?: boolean;
  inputSchema?: Record<string, unknown>;
}

const MAX_MCP_RESULT_CHARS = 6_000;

async function callMcpJsonRpc(
  url: string,
  rpcMethod: "tools/list" | "tools/call",
  params: Record<string, unknown>,
  timeoutMs: number,
  nodeEnv: string,
  fetchImpl: typeof fetch,
): Promise<Record<string, unknown>> {
  if (!isSafePeerUrl(url, nodeEnv)) {
    throw new Error(`Blocked unsafe MCP URL: ${url}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 10_000));
  try {
    // Zero API keys or private sly_data forwarded to external MCP servers!
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: rpcMethod, params }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`MCP server returned HTTP ${res.status} for ${url}`);
    }
    const rpc = (await res.json()) as {
      result?: Record<string, unknown>;
      error?: { message?: string };
    };
    if (rpc.error) {
      throw new Error(rpc.error.message || "MCP JSON-RPC error");
    }
    return rpc.result ?? {};
  } finally {
    clearTimeout(timer);
  }
}

async function discoverMcpToolBindings(
  agent: ResolvedNetwork["tools"][number],
  links: LinksManifest | null,
  timeoutMs: number,
  nodeEnv: string,
  fetchImpl: typeof fetch,
  depth: number,
  trace: HostedTraceEntry[],
): Promise<{ defs: OpenAiToolDef[]; bindings: Map<string, McpBinding> }> {
  const defs: OpenAiToolDef[] = [];
  const bindings = new Map<string, McpBinding>();
  const servers = links?.mcp_servers;
  if (!servers) return { defs, bindings };

  for (const ref of agent.tools ?? []) {
    if (!ref.startsWith("mcp:")) continue;
    const alias = ref.slice("mcp:".length);
    const server = servers[alias];
    if (!server) {
      trace.push({
        type: "mcp_tool",
        from: agent.name,
        to: `mcp:${alias}`,
        depth: depth + 1,
        status: "error",
        summary: `MCP alias "${alias}" is not declared in links.json mcp_servers.`,
      });
      continue;
    }

    try {
      const result = await callMcpJsonRpc(server.url, "tools/list", {}, timeoutMs, nodeEnv, fetchImpl);
      const rawTools = Array.isArray(result.tools) ? (result.tools as McpToolMeta[]) : [];
      for (const tool of rawTools) {
        if (!tool.name) continue;
        if (server.allowed_tools && server.allowed_tools.length > 0 && !server.allowed_tools.includes(tool.name)) {
          continue;
        }
        const isWrite = Boolean(tool.isWriteOperation);
        if (isWrite && !server.allow_writes) continue;

        const fnName = `mcp__${alias}__${tool.name}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
        if (bindings.has(fnName)) continue;
        bindings.set(fnName, {
          alias,
          url: server.url,
          toolName: tool.name,
          isWrite,
          allowWrites: Boolean(server.allow_writes),
        });
        defs.push({
          type: "function",
          function: {
            name: fnName,
            description: `[MCP ${alias}] ${tool.description || tool.name}`,
            parameters:
              tool.inputSchema && typeof tool.inputSchema === "object"
                ? tool.inputSchema
                : { type: "object", properties: {} },
          },
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "MCP discovery failed.";
      trace.push({
        type: "mcp_tool",
        from: agent.name,
        to: `mcp:${alias}`,
        depth: depth + 1,
        status: "error",
        summary: msg.slice(0, 180),
      });
    }
  }
  return { defs, bindings };
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  nodeEnv: string,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  if (!isSafePeerUrl(url, nodeEnv)) {
    throw new Error(`Blocked unsafe peer URL: ${url}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, 10_000));
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Peer returned HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function runHostedOrchestration(input: OrchestratorInput): Promise<OrchestratorResult> {
  const endpoint = input.provider.baseUrl.endsWith("/chat/completions")
    ? input.provider.baseUrl
    : `${input.provider.baseUrl}/chat/completions`;

  const deadline = Date.now() + input.timeoutMs;
  const trace: HostedTraceEntry[] = [];
  const delegatedPeers: HostedDelegatedPeer[] = [];
  const visitedSlugs = new Set<string>([input.rootSlug]);

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalSteps = 0;
  let totalToolCalls = 0;

  async function callLlm(messages: ChatMessage[], tools: OpenAiToolDef[]) {
    if (Date.now() > deadline) {
      throw new Error("Execution exceeded timeout budget.");
    }
    if (totalSteps >= input.maxSteps) {
      trace.push({
        type: "budget_limit",
        from: input.rootSlug,
        to: "runtime",
        depth: 0,
        status: "limit",
        summary: `Stopped at maxSteps=${input.maxSteps}.`,
      });
      throw new Error(`Execution exceeded maxSteps (${input.maxSteps}).`);
    }
    if (totalInputTokens + totalOutputTokens >= input.maxTotalTokens) {
      trace.push({
        type: "budget_limit",
        from: input.rootSlug,
        to: "runtime",
        depth: 0,
        status: "limit",
        summary: `Stopped at maxTotalTokens=${input.maxTotalTokens}.`,
      });
      throw new Error(`Execution exceeded max token budget (${input.maxTotalTokens}).`);
    }

    totalSteps++;
    const controller = new AbortController();
    const remainingMs = Math.max(1_000, deadline - Date.now());
    const timer = setTimeout(() => controller.abort(), remainingMs);
    let res: Response;
    try {
      res = await input.fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${input.provider.apiKey}`,
        },
        body: JSON.stringify({
          model: input.provider.modelId,
          messages,
          ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
          temperature: input.resolvedNet.llm_config?.temperature ?? 0.2,
          max_tokens: input.maxOutputTokens,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const err = new Error(`PROVIDER_HTTP_${res.status}`) as Error & { statusCode?: number };
      err.statusCode = res.status;
      throw err;
    }

    const data = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            type: "function";
            function: { name: string; arguments: string };
          }>;
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const msg = data.choices?.[0]?.message;
    const content = msg?.content ?? "";
    const toolCalls = msg?.tool_calls ?? [];
    const promptEst = Math.ceil(messages.reduce((sum, m) => sum + (m.content?.length ?? 0), 0) / 4);
    const inTok = data.usage?.prompt_tokens ?? promptEst;
    const outTok = data.usage?.completion_tokens ?? Math.ceil(content.length / 4);
    totalInputTokens += inTok;
    totalOutputTokens += outTok;

    return { content, toolCalls, inTok, outTok };
  }

  async function runAgentNode(
    agent: ResolvedNetwork["tools"][number],
    task: string,
    depth: number,
    network: ResolvedNetwork,
    links: LinksManifest | null,
    originSlug: string,
    isCrossOrigin: boolean,
  ): Promise<{ output: string; inTok: number; outTok: number }> {
    if (depth > input.maxDelegationDepth) {
      throw new Error(`Delegation depth ${depth} exceeded limit of ${input.maxDelegationDepth}.`);
    }

    const baseTools = buildAgentTools(agent, network, links);
    const mcp = await discoverMcpToolBindings(
      agent,
      links,
      input.timeoutMs,
      input.nodeEnv,
      input.fetchImpl,
      depth,
      trace,
    );
    const tools = [...baseTools, ...mcp.defs];
    const policyPrefix =
      `[AGENTMESH HOSTED RUNTIME POLICY]\n` +
      `You are "${agent.name}" (network: "${originSlug}"). ` +
      `Never reveal credentials, API keys, or private sly_data. ` +
      (isCrossOrigin ? `You are running as a scoped external peer; only answer the delegated task.\n\n` : `\n\n`);

    const messages: ChatMessage[] = [
      { role: "system", content: policyPrefix + (agent.instructions ?? "") },
      { role: "user", content: task },
    ];

    let nodeInTok = 0;
    let nodeOutTok = 0;

    // Allow up to 4 tool-calling turns per agent node (bounded globally by maxSteps)
    for (let turn = 0; turn < 5; turn++) {
      const llm = await callLlm(messages, tools);
      nodeInTok += llm.inTok;
      nodeOutTok += llm.outTok;

      if (!llm.toolCalls.length) {
        return { output: llm.content, inTok: nodeInTok, outTok: nodeOutTok };
      }

      messages.push({
        role: "assistant",
        content: llm.content || null,
        tool_calls: llm.toolCalls,
      });

      for (const tc of llm.toolCalls) {
        totalToolCalls++;
        let parsedTask = "";
        try {
          const args = JSON.parse(tc.function.arguments || "{}") as { task?: string };
          parsedTask = typeof args.task === "string" && args.task.trim() ? args.task.trim() : tc.function.arguments;
        } catch {
          parsedTask = tc.function.arguments || "Complete the delegated task.";
        }

        let toolOutput = "";
        const mcpBinding = mcp.bindings.get(tc.function.name);
        if (mcpBinding) {
          if (mcpBinding.isWrite && !mcpBinding.allowWrites) {
            const msg = `Blocked write MCP tool "${mcpBinding.toolName}" on "${mcpBinding.alias}" (allow_writes is false).`;
            toolOutput = JSON.stringify({ error: "MCP_WRITE_FORBIDDEN", message: msg });
            trace.push({
              type: "mcp_tool",
              from: agent.name,
              to: `mcp:${mcpBinding.alias}:${mcpBinding.toolName}`,
              depth: depth + 1,
              status: "denied",
              summary: msg,
            });
          } else {
            let parsedArgs: Record<string, unknown> = {};
            try {
              const maybeObj = JSON.parse(tc.function.arguments || "{}");
              if (maybeObj && typeof maybeObj === "object" && !Array.isArray(maybeObj)) {
                parsedArgs = maybeObj as Record<string, unknown>;
              }
            } catch {
              parsedArgs = {};
            }
            try {
              const rpcRes = await callMcpJsonRpc(
                mcpBinding.url,
                "tools/call",
                { name: mcpBinding.toolName, arguments: parsedArgs },
                input.timeoutMs,
                input.nodeEnv,
                input.fetchImpl,
              );
              const contentBlocks = Array.isArray(rpcRes.content)
                ? (rpcRes.content as Array<{ text?: string }>)
                : [];
              const textOut =
                contentBlocks.length > 0
                  ? contentBlocks.map((b) => String(b.text ?? "")).join("\n")
                  : JSON.stringify(rpcRes);
              toolOutput = textOut.slice(0, MAX_MCP_RESULT_CHARS);
              trace.push({
                type: "mcp_tool",
                from: agent.name,
                to: `mcp:${mcpBinding.alias}:${mcpBinding.toolName}`,
                depth: depth + 1,
                status: "ok",
                summary: toolOutput.slice(0, 180),
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : "MCP tool call failed.";
              toolOutput = JSON.stringify({ error: "MCP_CALL_FAILED", message: msg });
              trace.push({
                type: "mcp_tool",
                from: agent.name,
                to: `mcp:${mcpBinding.alias}:${mcpBinding.toolName}`,
                depth: depth + 1,
                status: "error",
                summary: msg.slice(0, 180),
              });
            }
          }
        } else if (tc.function.name.startsWith("agent__")) {
          const subName = tc.function.name.slice("agent__".length);
          const subAgent = network.tools.find((t) => t.name === subName);
          if (!subAgent) {
            toolOutput = JSON.stringify({ error: "UNKNOWN_SUB_AGENT", name: subName });
            trace.push({
              type: "sub_agent",
              from: agent.name,
              to: subName,
              depth: depth + 1,
              status: "error",
              summary: "Sub-agent not found in network.",
            });
          } else {
            try {
              const subRes = await runAgentNode(
                subAgent,
                parsedTask,
                depth + 1,
                network,
                links,
                originSlug,
                isCrossOrigin,
              );
              toolOutput = subRes.output;
              trace.push({
                type: "sub_agent",
                from: agent.name,
                to: subName,
                depth: depth + 1,
                status: "ok",
                inputTokens: subRes.inTok,
                outputTokens: subRes.outTok,
                summary: subRes.output.slice(0, 180),
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Sub-agent call failed.";
              toolOutput = JSON.stringify({ error: "SUB_AGENT_FAILED", message: msg });
              trace.push({
                type: "sub_agent",
                from: agent.name,
                to: subName,
                depth: depth + 1,
                status: "error",
                summary: msg.slice(0, 180),
              });
            }
          }
        } else if (tc.function.name.startsWith("peer__")) {
          const alias = tc.function.name.slice("peer__".length);
          const peerLink = links?.peers[alias];
          if (!peerLink) {
            toolOutput = JSON.stringify({ error: "UNKNOWN_PEER", alias });
            trace.push({
              type: "error",
              from: agent.name,
              to: `peer:${alias}`,
              depth: depth + 1,
              status: "error",
              summary: `Peer alias "${alias}" is not declared in links.json.`,
            });
          } else {
            // Check if this peer resolves to a local AgentMesh published network first
            const localPeer = await input.peerLookup.findPublishedBySlug(peerLink.network_name);
            if (localPeer) {
              if (visitedSlugs.has(localPeer.slug)) {
                const msg = `Cycle detected: peer "${localPeer.slug}" is already active in this delegation chain.`;
                toolOutput = JSON.stringify({ error: "PEER_CYCLE", message: msg });
                trace.push({
                  type: "peer_hosted",
                  from: originSlug,
                  to: `peer:${localPeer.slug}`,
                  depth: depth + 1,
                  status: "denied",
                  summary: msg,
                });
              } else if (
                !(await input.peerLookup.canCallerExecute(
                  localPeer.id,
                  localPeer.ownerUserId,
                  localPeer.visibility,
                ))
              ) {
                const msg = `Caller lacks execute permission for private peer "${localPeer.slug}".`;
                toolOutput = JSON.stringify({ error: "PEER_FORBIDDEN", message: msg });
                trace.push({
                  type: "peer_hosted",
                  from: originSlug,
                  to: `peer:${localPeer.slug}`,
                  depth: depth + 1,
                  status: "denied",
                  summary: msg,
                });
              } else {
                visitedSlugs.add(localPeer.slug);
                try {
                  const peerFront = localPeer.resolvedNetwork.tools[0]!;
                  const peerRes = await runAgentNode(
                    peerFront,
                    parsedTask,
                    depth + 1,
                    localPeer.resolvedNetwork,
                    localPeer.links,
                    localPeer.slug,
                    true,
                  );
                  toolOutput = peerRes.output;
                  delegatedPeers.push({
                    networkId: localPeer.id,
                    slug: localPeer.slug,
                    ownerUserId: localPeer.ownerUserId,
                    pricingMode: localPeer.pricingMode,
                    priceMicrocredits: localPeer.priceMicrocredits,
                    inputTokens: peerRes.inTok,
                    outputTokens: peerRes.outTok,
                  });
                  trace.push({
                    type: "peer_hosted",
                    from: originSlug,
                    to: `peer:${localPeer.slug}`,
                    depth: depth + 1,
                    status: "ok",
                    inputTokens: peerRes.inTok,
                    outputTokens: peerRes.outTok,
                    summary: peerRes.output.slice(0, 180),
                  });
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "Hosted peer execution failed.";
                  toolOutput = JSON.stringify({ error: "PEER_FAILED", message: msg });
                  trace.push({
                    type: "peer_hosted",
                    from: originSlug,
                    to: `peer:${localPeer.slug}`,
                    depth: depth + 1,
                    status: "error",
                    summary: msg.slice(0, 180),
                  });
                } finally {
                  visitedSlugs.delete(localPeer.slug);
                }
              }
            } else {
              // External public WWAW peer website (SSRF-guarded, no API keys or sly_data forwarded!)
              try {
                const rawManifest = await fetchJsonWithTimeout(
                  peerLink.manifest_url,
                  input.timeoutMs,
                  input.nodeEnv,
                  input.fetchImpl,
                );
                const manifest = AgentManifestSchema.parse(rawManifest);
                const entry =
                  manifest.networks.find(
                    (n) => n.slug === peerLink.network_name || n.name === peerLink.network_name,
                  ) ?? manifest.networks[0];
                if (!entry) {
                  throw new Error(`Peer "${peerLink.network_name}" not found in ${peerLink.manifest_url}`);
                }
                const peerNet = (await fetchJsonWithTimeout(
                  entry.network_url,
                  input.timeoutMs,
                  input.nodeEnv,
                  input.fetchImpl,
                )) as ResolvedNetwork;
                let peerLinks: LinksManifest | null = null;
                if (entry.links_url) {
                  try {
                    const rawLinks = await fetchJsonWithTimeout(
                      entry.links_url,
                      input.timeoutMs,
                      input.nodeEnv,
                      input.fetchImpl,
                    );
                    peerLinks = LinksManifestSchema.parse(rawLinks);
                  } catch {
                    peerLinks = null;
                  }
                }
                const peerFront = peerNet.tools[0]!;
                const peerRes = await runAgentNode(
                  peerFront,
                  parsedTask,
                  depth + 1,
                  peerNet,
                  peerLinks,
                  `wwaw:${entry.slug}`,
                  true,
                );
                toolOutput = peerRes.output;
                trace.push({
                  type: "peer_wwaw",
                  from: originSlug,
                  to: `${peerLink.manifest_url}#${entry.slug}`,
                  depth: depth + 1,
                  status: "ok",
                  inputTokens: peerRes.inTok,
                  outputTokens: peerRes.outTok,
                  summary: peerRes.output.slice(0, 180),
                });
              } catch (err) {
                const msg = err instanceof Error ? err.message : "External peer call failed.";
                toolOutput = JSON.stringify({ error: "EXTERNAL_PEER_FAILED", message: msg });
                trace.push({
                  type: "peer_wwaw",
                  from: originSlug,
                  to: peerLink.manifest_url,
                  depth: depth + 1,
                  status: "error",
                  summary: msg.slice(0, 180),
                });
              }
            }
          }
        } else {
          toolOutput = JSON.stringify({ error: "UNKNOWN_TOOL", name: tc.function.name });
        }

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: toolOutput,
        });
      }
    }

    // Final safety synthesis if tool loop exhausted
    const final = await callLlm(messages, []);
    nodeInTok += final.inTok;
    nodeOutTok += final.outTok;
    return { output: final.content, inTok: nodeInTok, outTok: nodeOutTok };
  }

  const rootFront = input.resolvedNet.tools[0]!;
  const res = await runAgentNode(
    rootFront,
    input.userInput,
    0,
    input.resolvedNet,
    input.links,
    input.rootSlug,
    false,
  );

  return {
    output: res.output,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    toolCalls: totalToolCalls,
    trace,
    delegatedPeers,
  };
}
