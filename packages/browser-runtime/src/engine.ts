import type { NeuroSanAgentSpec } from "@agentmesh/shared";
import { loadWwawNetwork } from "./loader.js";
import { callCallerRouter, type OpenAiToolDefinition } from "./router.js";
import {
  BudgetExceededError,
  boundHistory,
  buildSafeSystemPrompt,
  filterPrivateContext,
} from "./security.js";
import {
  DEFAULT_BROWSER_BUDGET,
  type ExecutionBudget,
  type ExecutionOptions,
  type ExecutionResult,
  type LoadedNetworkBundle,
  type RuntimeEvent,
  type RuntimeMessage,
} from "./types.js";

/**
 * Executes a validated WWAW / Neuro SAN agent network inside the browser runtime.
 *
 * Security invariants:
 * - Active caller router always overrides peer `llm_config` / `model_preference`.
 * - API keys are never passed into agent prompts, tool args, or peer networks.
 * - Cross-origin peer loads require explicit origin consent before any fetch.
 * - Private `sly_data` context is stripped by default (and ALWAYS on cross-origin calls).
 * - Strict step, delegation depth, token, and wall-clock budgets abort runaway graphs.
 */
export async function executeNetwork(
  bundle: LoadedNetworkBundle,
  options: ExecutionOptions,
): Promise<ExecutionResult> {
  const budget: ExecutionBudget = { ...DEFAULT_BROWSER_BUDGET, ...(options.budget ?? {}) };
  const startedAt = Date.now();
  const events: RuntimeEvent[] = [];
  const approvedOrigins = new Set<string>([bundle.origin]);
  if (options.sameOrigin) approvedOrigins.add(options.sameOrigin);

  const emit = (event: RuntimeEvent) => {
    events.push(event);
    options.onEvent?.(event);
  };

  let stepsUsed = 0;
  let tokensUsed = 0;
  let maxDepthReached = 0;

  const agentsByName = new Map<string, NeuroSanAgentSpec>(
    bundle.network.tools.map((agent) => [agent.name, agent]),
  );
  const frontAgent = bundle.network.tools[0]!;

  function assertBudget(depth: number) {
    if (options.signal?.aborted) {
      throw new Error("Execution aborted by caller.");
    }
    if (Date.now() - startedAt > budget.maxExecutionMs) {
      throw new BudgetExceededError(`Execution exceeded timeout budget of ${budget.maxExecutionMs}ms.`);
    }
    if (stepsUsed >= budget.maxSteps) {
      throw new BudgetExceededError(`Execution exceeded maxSteps budget of ${budget.maxSteps}.`);
    }
    if (tokensUsed >= budget.maxTokens) {
      throw new BudgetExceededError(`Execution exceeded maxTokens budget of ${budget.maxTokens}.`);
    }
    if (depth > budget.maxDelegationDepth) {
      throw new BudgetExceededError(`Delegation depth ${depth} exceeded limit of ${budget.maxDelegationDepth}.`);
    }
  }

  function buildToolsForAgent(agent: NeuroSanAgentSpec, currentBundle: LoadedNetworkBundle): OpenAiToolDefinition[] {
    const defs: OpenAiToolDefinition[] = [];
    for (const ref of agent.tools) {
      if (ref.startsWith("mcp:")) {
        const toolName = ref.slice(4);
        defs.push({
          type: "function",
          function: {
            name: `mcp__${toolName}`,
            description: `External MCP tool "${toolName}" (requires runtime confirmation).`,
            parameters: { type: "object", properties: { input: { type: "object" } } },
          },
        });
      } else if (ref.startsWith("peer:")) {
        const alias = ref.slice(5);
        const peer = currentBundle.links?.peers[alias];
        defs.push({
          type: "function",
          function: {
            name: `peer__${alias}`,
            description: peer?.description ?? `External peer agent network "${alias}" (requires origin consent).`,
            parameters: {
              type: "object",
              properties: { task: { type: "string", description: "Scoped task for the peer network." } },
              required: ["task"],
            },
          },
        });
      } else {
        const target = agentsByName.get(ref);
        if (target) {
          defs.push({
            type: "function",
            function: {
              name: target.name,
              description: target.function?.description ?? `Delegate task to sub-agent "${target.name}".`,
              parameters: (target.function?.parameters as Record<string, unknown>) ?? {
                type: "object",
                properties: { task: { type: "string", description: "Subtask instructions." } },
                required: ["task"],
              },
            },
          });
        }
      }
    }
    return defs;
  }

  async function runAgent(
    agent: NeuroSanAgentSpec,
    taskInput: string,
    depth: number,
    activeBundle: LoadedNetworkBundle,
    isCrossOrigin: boolean,
    initialHistory?: RuntimeMessage[],
  ): Promise<{ output: string; history: RuntimeMessage[] }> {
    assertBudget(depth);
    if (depth > maxDepthReached) maxDepthReached = depth;

    const allowMeta = agent.allow as
      | { private_context_policy?: "deny_by_default" | "allowlist"; private_context_keys?: string[] }
      | undefined;

    const safeContext = filterPrivateContext(
      options.privateContext,
      allowMeta?.private_context_policy ?? "deny_by_default",
      allowMeta?.private_context_keys ?? [],
      isCrossOrigin,
    );

    const sysPrompt = buildSafeSystemPrompt(agent.name, agent.instructions ?? "", agent.command);
    const messages: RuntimeMessage[] = initialHistory?.length
      ? [{ role: "system", content: sysPrompt }, ...initialHistory.filter((m) => m.role !== "system")]
      : [{ role: "system", content: sysPrompt }];

    const userContent =
      Object.keys(safeContext).length > 0
        ? `${taskInput}\n\n[ALLOWED CONTEXT]\n${JSON.stringify(safeContext)}`
        : taskInput;
    messages.push({ role: "user", content: userContent });

    const tools = buildToolsForAgent(agent, activeBundle);

    while (true) {
      assertBudget(depth);
      stepsUsed++;

      emit({
        type: "llm_request",
        agent: agent.name,
        modelId: options.router.modelId,
        step: stepsUsed,
        timestamp: new Date().toISOString(),
      });

      // Active caller router ALWAYS overrides peer/agent model preferences!
      const result = await callCallerRouter({
        router: options.router,
        messages: boundHistory(messages, 24),
        tools,
        temperature: activeBundle.network.llm_config?.temperature,
        maxTokens: activeBundle.network.llm_config?.max_tokens,
        signal: options.signal,
        fetchImpl: options.fetchImpl,
        onDelta: (delta) =>
          emit({
            type: "llm_chunk",
            agent: agent.name,
            delta,
            timestamp: new Date().toISOString(),
          }),
      });

      tokensUsed += result.inputTokens + result.outputTokens;
      emit({
        type: "llm_complete",
        agent: agent.name,
        modelId: options.router.modelId,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        timestamp: new Date().toISOString(),
      });

      if (tokensUsed > budget.maxTokens) {
        throw new BudgetExceededError(`Token budget exceeded (${tokensUsed} > ${budget.maxTokens}).`);
      }

      if (result.toolCalls.length === 0) {
        messages.push({ role: "assistant", content: result.content });
        return { output: result.content, history: messages };
      }

      messages.push({
        role: "assistant",
        content: result.content,
        tool_calls: result.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments),
          },
        })),
      });

      for (const tc of result.toolCalls) {
        emit({
          type: "tool_call_request",
          agent: agent.name,
          toolName: tc.name,
          args: tc.arguments,
          timestamp: new Date().toISOString(),
        });

        let toolResultText: string;

        if (tc.name.startsWith("mcp__")) {
          const mcpName = tc.name.slice(5);
          const approved = options.onToolConfirm
            ? await options.onToolConfirm({ agent: agent.name, toolName: mcpName, args: tc.arguments })
            : false;
          if (!approved) {
            toolResultText = JSON.stringify({ error: "TOOL_DENIED", message: "User did not approve tool call." });
          } else if (!options.onExecuteTool) {
            toolResultText = JSON.stringify({
              error: "MCP_EXECUTOR_UNAVAILABLE",
              message: "No MCP tool executor is attached in this browser runtime session.",
            });
          } else {
            toolResultText = await options.onExecuteTool({
              agent: agent.name,
              toolName: mcpName,
              args: tc.arguments,
            });
          }
        } else if (tc.name.startsWith("peer__")) {
          const alias = tc.name.slice(6);
          const peerLink = activeBundle.links?.peers[alias];
          if (!peerLink) {
            toolResultText = JSON.stringify({ error: "UNKNOWN_PEER", message: `Peer "${alias}" not in links.json.` });
          } else {
            try {
              // Cross-origin peer executes with CALLER'S router and NO private context!
              const peerBundle = await loadWwawNetwork({
                manifestUrlOrOrigin: peerLink.manifest_url,
                networkName: peerLink.network_name,
                sameOrigin: options.sameOrigin,
                approvedOrigins,
                onOriginConsent: options.onOriginConsent,
                onEvent: emit,
                fetchImpl: options.fetchImpl,
                signal: options.signal,
              });
              const peerTask =
                typeof tc.arguments.task === "string"
                  ? tc.arguments.task
                  : JSON.stringify(tc.arguments);
              emit({
                type: "delegation_start",
                from: agent.name,
                to: `peer:${alias}/${peerBundle.networkName}`,
                depth: depth + 1,
                input: peerTask,
                timestamp: new Date().toISOString(),
              });
              const peerFront = peerBundle.network.tools[0]!;
              const peerRes = await runAgent(peerFront, peerTask, depth + 1, peerBundle, true);
              emit({
                type: "delegation_end",
                agent: `peer:${alias}/${peerBundle.networkName}`,
                depth: depth + 1,
                summary: peerRes.output.slice(0, 240),
                timestamp: new Date().toISOString(),
              });
              toolResultText = peerRes.output;
            } catch (err) {
              toolResultText = JSON.stringify({
                error: "PEER_EXECUTION_FAILED",
                message: err instanceof Error ? err.message : "Failed calling peer network.",
              });
            }
          }
        } else {
          const subAgent = agentsByName.get(tc.name);
          if (!subAgent || !agent.tools.includes(tc.name)) {
            toolResultText = JSON.stringify({
              error: "UNAUTHORIZED_DELEGATION",
              message: `Agent "${agent.name}" is not authorized to call "${tc.name}".`,
            });
          } else {
            const subTask =
              typeof tc.arguments.task === "string"
                ? tc.arguments.task
                : JSON.stringify(tc.arguments);
            emit({
              type: "delegation_start",
              from: agent.name,
              to: subAgent.name,
              depth: depth + 1,
              input: subTask,
              timestamp: new Date().toISOString(),
            });
            const subRes = await runAgent(subAgent, subTask, depth + 1, activeBundle, isCrossOrigin);
            emit({
              type: "delegation_end",
              agent: subAgent.name,
              depth: depth + 1,
              summary: subRes.output.slice(0, 240),
              timestamp: new Date().toISOString(),
            });
            toolResultText = subRes.output;
          }
        }

        emit({
          type: "tool_result",
          agent: agent.name,
          toolName: tc.name,
          result: toolResultText.slice(0, 500),
          timestamp: new Date().toISOString(),
        });

        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: toolResultText,
        });
      }
    }
  }

  try {
    const res = await runAgent(frontAgent, options.userInput, 0, bundle, false, options.history);
    emit({
      type: "done",
      finalOutput: res.output,
      stepsUsed,
      tokensUsed,
      timestamp: new Date().toISOString(),
    });
    return {
      finalOutput: res.output,
      stepsUsed,
      tokensUsed,
      maxDepthReached,
      modelUsed: options.router.modelId,
      history: res.history,
      events,
    };
  } catch (err) {
    emit({
      type: "error",
      code: err instanceof BudgetExceededError ? err.code : "RUNTIME_ERROR",
      message: err instanceof Error ? err.message : "Unknown browser runtime error.",
      timestamp: new Date().toISOString(),
    });
    throw err;
  }
}
