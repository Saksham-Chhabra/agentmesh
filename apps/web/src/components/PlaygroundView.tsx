import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  History,
  KeyRound,
  MessageSquarePlus,
  Play,
  Server,
  ShieldAlert,
  Square,
  Trash2,
} from "lucide-react";
import {
  executeNetwork,
  loadWwawNetwork,
  type LoadedNetworkBundle,
  type RuntimeEvent,
  type RuntimeMessage,
} from "@agentmesh/browser-runtime";
import {
  loadPlaygroundHistory,
  savePlaygroundHistory,
  upsertPlaygroundTurn,
  type PlaygroundThread,
  type PlaygroundTurn,
} from "../lib/playground-history";
import { ConfirmDialog } from "./ConfirmDialog";
import { HelpCard } from "./HelpCard";
import { MarkdownOutput } from "./MarkdownOutput";

const HOSTED_BASE = import.meta.env.VITE_HOSTED_RUNTIME_URL ?? "http://127.0.0.1:4100";

function makeThreadId(): string {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function PlaygroundView({
  initialSlug,
  userId = "guest",
}: {
  initialSlug?: string | null;
  userId?: string;
}) {
  const [mode, setMode] = useState<"browser" | "hosted">("browser");
  const [manifestUrl, setManifestUrl] = useState(
    `${window.location.origin}/.well-known/agent-manifest.json`,
  );
  const [networkName, setNetworkName] = useState(initialSlug ?? "");
  const [bundle, setBundle] = useState<LoadedNetworkBundle | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);

  // BYOK config kept STRICTLY in React memory (never persisted or sent to AgentMesh backend)
  const [routerBaseUrl, setRouterBaseUrl] = useState("https://api.deepseek.com");
  const [modelId, setModelId] = useState("deepseek-flash");
  const [apiKey, setApiKey] = useState("");
  const [useStream, setUseStream] = useState(true);

  const [maxSteps, setMaxSteps] = useState(12);
  const [maxDepth, setMaxDepth] = useState(3);
  const [maxTokens, setMaxTokens] = useState(8000);

  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [streamOutput, setStreamOutput] = useState("");
  const [showRawOutput, setShowRawOutput] = useState(false);
  const [history, setHistory] = useState<RuntimeMessage[]>([]);
  const [approvedOrigins, setApprovedOrigins] = useState<string[]>([]);
  const [events, setEvents] = useState<RuntimeEvent[]>([]);
  const [expandedEventIdx, setExpandedEventIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Persistent Chat History (per user, zero API keys/tokens stored!)
  const [threads, setThreads] = useState<PlaygroundThread[]>(() => loadPlaygroundHistory(userId));
  const [activeThreadId, setActiveThreadId] = useState<string>(() => makeThreadId());
  const [activeTurns, setActiveTurns] = useState<PlaygroundTurn[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Hosted execution client state
  const [hostedSlug, setHostedSlug] = useState(initialSlug ?? "");
  const [hostedToken, setHostedToken] = useState("");
  const [hostedTier, setHostedTier] = useState<"primary" | "premium" | "byok">("primary");
  const [hostedInput, setHostedInput] = useState("");
  const [hostedRunning, setHostedRunning] = useState(false);
  const [hostedResult, setHostedResult] = useState<Record<string, unknown> | null>(null);
  const [hostedError, setHostedError] = useState<string | null>(null);

  const [pendingConsent, setPendingConsent] = useState<{
    origin: string;
    url: string;
    reason: string;
    resolve: (ok: boolean) => void;
  } | null>(null);

  useEffect(() => {
    setThreads(loadPlaygroundHistory(userId));
  }, [userId]);

  useEffect(() => {
    if (initialSlug) {
      setNetworkName(initialSlug);
      setHostedSlug(initialSlug);
    }
  }, [initialSlug]);

  const filteredThreads = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.networkSlug.toLowerCase().includes(q) ||
        t.turns.some((turn) => turn.content.toLowerCase().includes(q)),
    );
  }, [threads, historyQuery]);

  function recordTurn(entry: {
    mode: "browser" | "hosted";
    networkSlug: string;
    manifestUrl: string;
    modelId: string;
    userPrompt: string;
    assistantOutput: string;
    chargedMicrocredits?: number;
    coveredBySubscription?: boolean;
  }) {
    const now = new Date().toISOString();
    setActiveTurns((prev) => [
      ...prev,
      { role: "user", content: entry.userPrompt, createdAt: now },
      {
        role: "assistant",
        content: entry.assistantOutput,
        createdAt: now,
        modelId: entry.modelId,
        chargedMicrocredits: entry.chargedMicrocredits,
        coveredBySubscription: entry.coveredBySubscription,
      },
    ]);
    setThreads((prev) => {
      const next = upsertPlaygroundTurn(prev, { threadId: activeThreadId, ...entry });
      savePlaygroundHistory(userId, next);
      return next;
    });
  }

  function startNewChat() {
    setActiveThreadId(makeThreadId());
    setActiveTurns([]);
    setHistory([]);
    setStreamOutput("");
    setHostedResult(null);
    setEvents([]);
    setError(null);
    setHostedError(null);
  }

  function openThread(thread: PlaygroundThread) {
    setActiveThreadId(thread.id);
    setMode(thread.mode);
    setActiveTurns(thread.turns);
    setHistory(thread.turns.map((t) => ({ role: t.role, content: t.content })));
    setStreamOutput("");
    setHostedResult(null);
    if (thread.mode === "browser") {
      setNetworkName(thread.networkSlug);
      if (thread.manifestUrl) setManifestUrl(thread.manifestUrl);
      if (thread.modelId) setModelId(thread.modelId);
    } else {
      setHostedSlug(thread.networkSlug);
    }
    setHistoryOpen(false);
  }

  function deleteThread(threadId: string) {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      savePlaygroundHistory(userId, next);
      return next;
    });
    if (activeThreadId === threadId) {
      startNewChat();
    }
  }

  function requestConsent(req: { origin: string; url: string; reason: string }): Promise<boolean> {
    if (approvedOrigins.includes(req.origin)) return Promise.resolve(true);
    return new Promise((resolve) => {
      setPendingConsent({
        ...req,
        resolve: (ok) => {
          if (ok) setApprovedOrigins((prev) => (prev.includes(req.origin) ? prev : [...prev, req.origin]));
          resolve(ok);
        },
      });
    });
  }

  async function runHosted() {
    if (!hostedSlug.trim() || !hostedInput.trim() || !hostedToken.trim()) {
      setHostedError("Provide a published network slug, Bearer API key/session token, and prompt.");
      return;
    }
    setHostedRunning(true);
    setHostedError(null);
    setHostedResult(null);
    const currentPrompt = hostedInput.trim();
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hostedToken.trim()}`,
      };
      if (hostedTier === "byok") {
        headers["X-Byok-Base-Url"] = routerBaseUrl.trim();
        headers["X-Byok-Model-Id"] = modelId.trim();
        headers["X-Byok-Api-Key"] = apiKey.trim();
      }
      const res = await fetch(`${HOSTED_BASE}/v1/execute`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          networkSlug: hostedSlug.trim(),
          input: currentPrompt,
          modelTier: hostedTier,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setHostedError(`HTTP ${res.status}: ${String(json.message ?? json.error ?? "Execution failed.")}`);
      } else {
        setHostedResult(json);
        setHostedInput("");
        const billingObj = json.billing as
          | { chargedMicrocredits?: number; coveredBySubscription?: boolean }
          | undefined;
        recordTurn({
          mode: "hosted",
          networkSlug: hostedSlug.trim(),
          manifestUrl: "",
          modelId: String(json.modelId ?? hostedTier),
          userPrompt: currentPrompt,
          assistantOutput: String(json.output ?? ""),
          chargedMicrocredits: billingObj?.chargedMicrocredits,
          coveredBySubscription: billingObj?.coveredBySubscription,
        });
      }
    } catch (err) {
      setHostedError(
        err instanceof Error
          ? `Could not reach hosted runtime at ${HOSTED_BASE}: ${err.message}`
          : "Hosted execution request failed.",
      );
    } finally {
      setHostedRunning(false);
    }
  }

  async function handleLoadNetwork() {
    setLoadingNet(true);
    setError(null);
    setEvents([]);
    setBundle(null);
    try {
      const loaded = await loadWwawNetwork({
        manifestUrlOrOrigin: manifestUrl,
        networkName: networkName.trim() || undefined,
        sameOrigin: window.location.origin,
        onOriginConsent: requestConsent,
        onEvent: (ev) => setEvents((prev) => [...prev.slice(-100), ev]),
      });
      setBundle(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load network.");
    } finally {
      setLoadingNet(false);
    }
  }

  async function handleRun() {
    if (!bundle || !prompt.trim()) return;
    if (!routerBaseUrl.trim() || !modelId.trim()) {
      setError("Configure an inference base URL and model identifier before running.");
      return;
    }

    setRunning(true);
    setError(null);
    setStreamOutput("");
    setEvents([]);
    const controller = new AbortController();
    abortRef.current = controller;
    const currentPrompt = prompt.trim();

    let receivedChunk = false;
    let accumulated = "";
    try {
      const result = await executeNetwork(bundle, {
        userInput: currentPrompt,
        sameOrigin: window.location.origin,
        history,
        signal: controller.signal,
        budget: { maxSteps, maxDelegationDepth: maxDepth, maxTokens, maxExecutionMs: 90_000 },
        router: {
          baseUrl: routerBaseUrl.trim(),
          modelId: modelId.trim(),
          apiKey: apiKey.trim() || undefined,
          stream: useStream,
        },
        onOriginConsent: requestConsent,
        onEvent: (ev) => {
          setEvents((prev) => [...prev.slice(-120), ev]);
          if (ev.type === "llm_chunk") {
            receivedChunk = true;
            accumulated += ev.delta;
            setStreamOutput((prev) => prev + ev.delta);
          }
        },
      });
      const finalReply = receivedChunk ? accumulated : result.finalOutput;
      setStreamOutput("");
      setHistory(result.history);
      setPrompt("");
      recordTurn({
        mode: "browser",
        networkSlug: bundle.networkName,
        manifestUrl,
        modelId: modelId.trim(),
        userPrompt: currentPrompt,
        assistantOutput: finalReply,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Browser runtime execution failed.");
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  const visibleTurns = activeTurns.filter((_, idx) => {
    const turn = activeTurns[idx]!;
    return mode === "hosted" ? true : Boolean(turn.content);
  });

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Playground</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Execute public WWAW networks in your browser or run authenticated hosted networks with full chat history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHistoryOpen((open) => !open)}
            className="btn-secondary min-h-[36px] px-3 text-[13px]"
          >
            <History className="h-3.5 w-3.5" />
            History ({threads.length})
          </button>
          <button
            type="button"
            onClick={startNewChat}
            className="btn-secondary min-h-[36px] px-3 text-[13px]"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New chat
          </button>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex rounded-lg bg-[#0e1013] p-1"
              style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
            >
              <button
                type="button"
                onClick={() => setMode("browser")}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
                  mode === "browser" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Browser Local
              </button>
              <button
                type="button"
                onClick={() => setMode("hosted")}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
                  mode === "hosted" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                Hosted Paid
              </button>
            </div>
            <HelpCard
              title="Browser Local vs. Hosted Paid"
              badge="Execution"
              body="Browser Local downloads a public WWAW network JSON and executes it right in your tab using your own API key (0 Mesh Credits). Hosted Paid runs authenticated or private networks on AgentMesh's backend with metering and subscription enforcement."
            />
          </div>
        </div>
      </header>

      {/* Toggleable Persistent Chat History Panel */}
      {historyOpen && (
        <section className="panel space-y-3 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13px] font-semibold text-[#f1f3f5]">
              Saved Playground Chats ({threads.length})
              <span className="ml-2 font-normal text-[12px] text-[#8b93a1]">
                Stored locally in this browser · API keys are never saved
              </span>
            </div>
            {threads.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="text-[12px] text-[#e8a3a3] hover:underline"
              >
                Clear all
              </button>
            )}
          </div>
          {threads.length > 3 && (
            <input
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Search past chats or network slugs…"
              className="field-input min-h-[34px] text-[12px]"
            />
          )}
          {filteredThreads.length === 0 ? (
            <p className="py-3 text-[13px] text-[#8b93a1]">
              No saved chats yet. Run a prompt in Browser Local or Hosted Paid to start your history.
            </p>
          ) : (
            <div className="max-h-64 divide-y divide-white/[0.06] overflow-y-auto rounded-lg bg-[#0e1013]">
              {filteredThreads.map((t) => {
                const isActive = t.id === activeThreadId;
                return (
                  <div
                    key={t.id}
                    className={`row-hover flex items-center justify-between gap-3 px-4 py-2.5 ${
                      isActive ? "bg-[#1a1e25]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openThread(t)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-[13px] font-medium text-[#f1f3f5]">{t.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#8b93a1]">
                        <span>{t.mode}</span>
                        <span>·</span>
                        <span>{t.networkSlug || "network"}</span>
                        <span>·</span>
                        <span>{Math.ceil(t.turns.length / 2)} turn(s)</span>
                        <span>·</span>
                        <span>{new Date(t.updatedAt).toLocaleString()}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteThread(t.id)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#e27d7d]"
                      aria-label={`Delete chat ${t.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {mode === "hosted" ? (
        <div className="panel space-y-4 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[#f1f3f5]">Authenticated Hosted Runtime</h2>
            <span className="font-mono text-[12px] text-[#8b93a1]">{HOSTED_BASE}/v1/execute</span>
          </div>
          {hostedError && (
            <div
              role="alert"
              className="rounded-lg px-3.5 py-2.5 text-[13px] text-[#e8a3a3]"
              style={{ backgroundColor: "rgba(226,125,125,0.08)", boxShadow: "0 0 0 1px rgba(226,125,125,0.25)" }}
            >
              {hostedError}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Network slug</span>
              <input
                value={hostedSlug}
                onChange={(e) => setHostedSlug(e.target.value)}
                placeholder="paid-analyst"
                className="field-input font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Model tier</span>
              <select
                value={hostedTier}
                onChange={(e) => setHostedTier(e.target.value as typeof hostedTier)}
                className="field-input"
              >
                <option value="primary">primary (DeepSeek Flash V4)</option>
                <option value="premium">premium (OpenAI OSS 120B)</option>
                <option value="byok">byok (ephemeral X-Byok-* headers)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Bearer API key / session token</span>
              <input
                type="password"
                autoComplete="off"
                value={hostedToken}
                onChange={(e) => setHostedToken(e.target.value)}
                placeholder="am_live_..."
                className="field-input font-mono"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-[12px] text-[#8b93a1]">Input prompt</span>
            <textarea
              rows={3}
              value={hostedInput}
              onChange={(e) => setHostedInput(e.target.value)}
              placeholder="Send an authenticated metered request to the hosted runtime…"
              className="field-input min-h-[88px]"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-[#8b93a1]">
              Owners testing their own network or free_local networks pay 0 MESH; non-owners running paid networks are metered automatically.
            </span>
            <button
              type="button"
              onClick={() => void runHosted()}
              disabled={hostedRunning}
              className="btn-primary disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {hostedRunning ? "Executing…" : "Execute hosted"}
            </button>
          </div>

          {visibleTurns.length > 0 && (
            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              {visibleTurns.map((turn, idx) => (
                <div
                  key={idx}
                  className={
                    turn.role === "user"
                      ? "rounded-lg bg-[#171a20] px-4 py-3 text-[13px] text-[#f1f3f5]"
                      : "rounded-lg bg-[#0b0c0e] p-5"
                  }
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                >
                  <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-[#8b93a1]">
                    <span>{turn.role === "user" ? "you" : `assistant · ${turn.modelId ?? "hosted"}`}</span>
                    {turn.role === "assistant" && turn.chargedMicrocredits !== undefined && (
                      <span className="text-[#5cd68d]">
                        {(turn.chargedMicrocredits / 1_000_000).toFixed(4)} MESH
                        {turn.coveredBySubscription ? " (subscription)" : ""}
                      </span>
                    )}
                  </div>
                  {turn.role === "user" ? (
                    <p className="whitespace-pre-wrap">{turn.content}</p>
                  ) : (
                    <MarkdownOutput content={turn.content} />
                  )}
                </div>
              ))}
            </div>
          )}

          {hostedResult && (
            <details className="text-[12px] text-[#8b93a1]">
              <summary className="cursor-pointer hover:text-[#f1f3f5]">Raw JSON response</summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-[#0b0c0e] p-3 font-mono text-[12px] text-[#b4bac4]">
                {JSON.stringify(hostedResult, null, 2)}
              </pre>
            </details>
          )}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Rail */}
          <div className="space-y-4 lg:col-span-4">
            <section className="panel space-y-3 rounded-xl p-5">
              <div className="text-[13px] font-semibold text-[#f1f3f5]">1. Network source</div>
              <label className="block space-y-1.5">
                <span className="text-[12px] text-[#8b93a1]">Manifest URL or origin</span>
                <input
                  value={manifestUrl}
                  onChange={(e) => setManifestUrl(e.target.value)}
                  className="field-input font-mono text-[12px]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[12px] text-[#8b93a1]">Network name (optional)</span>
                <input
                  value={networkName}
                  onChange={(e) => setNetworkName(e.target.value)}
                  placeholder="First entry if blank"
                  className="field-input font-mono text-[12px]"
                />
              </label>
              <button
                type="button"
                onClick={() => void handleLoadNetwork()}
                disabled={loadingNet}
                className="btn-primary w-full disabled:opacity-50"
              >
                {loadingNet ? "Fetching manifest…" : "Fetch & validate"}
              </button>
              {bundle && (
                <div
                  className="rounded-lg px-3 py-2.5 text-[12px] text-[#a7e6be]"
                  style={{
                    backgroundColor: "rgba(92, 214, 141, 0.08)",
                    boxShadow: "0 0 0 1px rgba(92, 214, 141, 0.24)",
                  }}
                >
                  <div className="flex items-center gap-1.5 font-medium text-[#f1f3f5]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#5cd68d]" />
                    {bundle.networkName} v{bundle.version}
                  </div>
                  <div className="mt-0.5 font-mono text-[12px] text-[#8b93a1]">
                    front: {bundle.network.tools[0]?.name} · {bundle.network.tools.length} agents
                  </div>
                </div>
              )}
            </section>

            <section className="panel space-y-3 rounded-xl p-5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#f1f3f5]">
                <KeyRound className="h-3.5 w-3.5 text-[#8b93a1]" />
                2. Caller router (BYOK)
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRouterBaseUrl("https://api.deepseek.com");
                    setModelId("deepseek-flash");
                  }}
                  className="min-h-[30px] rounded-md bg-[#171a20] px-2.5 text-[12px] text-[#b4bac4] transition-colors hover:bg-[#1d2128] hover:text-[#f1f3f5]"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                >
                  DeepSeek Flash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRouterBaseUrl("https://openrouter.ai/api/v1");
                    setModelId("openai/gpt-oss-120b");
                  }}
                  className="min-h-[30px] rounded-md bg-[#171a20] px-2.5 text-[12px] text-[#b4bac4] transition-colors hover:bg-[#1d2128] hover:text-[#f1f3f5]"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                >
                  OSS 120B
                </button>
              </div>
              <label className="block space-y-1.5">
                <span className="text-[12px] text-[#8b93a1]">Base URL (OpenAI-compatible)</span>
                <input
                  value={routerBaseUrl}
                  onChange={(e) => setRouterBaseUrl(e.target.value)}
                  className="field-input font-mono text-[12px]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[12px] text-[#8b93a1]">Model ID</span>
                <input
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="field-input font-mono text-[12px]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="flex items-center gap-1.5 text-[12px] text-[#8b93a1]">
                  <span>API key (memory only)</span>
                  <HelpCard
                    title="Memory-only BYOK Key"
                    badge="Security"
                    body="Your inference key stays strictly in React memory for this tab session. It is never written to localStorage, never logged, never sent to AgentMesh servers in Browser Local mode, and never forwarded to peer network origins."
                  />
                </span>
                <input
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="field-input font-mono text-[12px]"
                />
              </label>
              <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[12px] text-[#b4bac4]">
                <input
                  type="checkbox"
                  checked={useStream}
                  onChange={(e) => setUseStream(e.target.checked)}
                  className="h-4 w-4 accent-[#f1f3f5]"
                />
                Stream SSE deltas
              </label>
              <div className="space-y-2 border-t border-white/[0.06] pt-3">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#b4bac4]">
                  <span>Execution budgets</span>
                  <HelpCard
                    title="Execution Budgets"
                    badge="Safety"
                    body="Caps runaway multi-agent delegation loops. Steps limits total agent calls, Depth limits nested delegation hops (including cross-origin peers), and Tokens caps cumulative model spend for one run."
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="space-y-1 text-[12px] text-[#8b93a1]">
                    Steps
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={maxSteps}
                      onChange={(e) => setMaxSteps(Number(e.target.value))}
                      className="field-input font-mono text-[12px] tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-[12px] text-[#8b93a1]">
                    Depth
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={maxDepth}
                      onChange={(e) => setMaxDepth(Number(e.target.value))}
                      className="field-input font-mono text-[12px] tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 text-[12px] text-[#8b93a1]">
                    Tokens
                    <input
                      type="number"
                      min={256}
                      max={128000}
                      value={maxTokens}
                      onChange={(e) => setMaxTokens(Number(e.target.value))}
                      className="field-input font-mono text-[12px] tabular-nums"
                    />
                  </label>
                </div>
              </div>
            </section>
          </div>

          {/* Right Rail */}
          <div className="space-y-4 lg:col-span-8">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl px-4 py-3 text-[13px] text-[#e8a3a3]"
                style={{
                  backgroundColor: "rgba(226, 125, 125, 0.08)",
                  boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
                }}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e27d7d]" />
                <span>{error}</span>
              </div>
            )}

            <section className="panel space-y-3 rounded-xl p-5">
              <label className="block space-y-2">
                <span className="text-[12px] font-medium text-[#b4bac4]">Prompt for front agent</span>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe the task to send to the loaded front_man…"
                  className="field-input min-h-[108px] resize-y py-3 text-[14px] leading-relaxed"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[#8b93a1]">
                  Active caller router always overrides peer model preferences.
                </span>
                {running ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="btn-secondary text-[#e8a3a3]"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleRun()}
                    disabled={!bundle || !prompt.trim()}
                    className="btn-primary disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                    Run locally
                  </button>
                )}
              </div>
            </section>

            {/* Conversation Thread + Live Streaming Output */}
            <section className="panel rounded-xl">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3 text-[12px] font-medium text-[#b4bac4]">
                <span>Conversation ({Math.ceil(activeTurns.length / 2)} turns)</span>
                {(activeTurns.length > 0 || streamOutput) && (
                  <button
                    type="button"
                    onClick={() => setShowRawOutput((r) => !r)}
                    className="font-mono text-[12px] text-[#8b93a1] hover:text-[#f1f3f5]"
                  >
                    {showRawOutput ? "Rendered Markdown" : "Raw text"}
                  </button>
                )}
              </div>
              <div className="min-h-[160px] space-y-4 px-5 py-4">
                {activeTurns.length === 0 && !streamOutput ? (
                  <span className="text-[13px] text-[#8b93a1]">
                    Load a published network and run a prompt with your BYOK router.
                    Threads are saved automatically in History; BYOK runs use 0 Mesh Credits.
                  </span>
                ) : (
                  <>
                    {activeTurns.map((turn, idx) => (
                      <div
                        key={idx}
                        className={
                          turn.role === "user"
                            ? "rounded-lg bg-[#171a20] px-4 py-3 text-[13px] text-[#f1f3f5]"
                            : "rounded-lg bg-[#0b0c0e] p-4"
                        }
                        style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                      >
                        <div className="mb-1.5 font-mono text-[11px] text-[#8b93a1]">
                          {turn.role === "user" ? "you" : `assistant · ${turn.modelId ?? modelId}`}
                        </div>
                        {turn.role === "user" ? (
                          <p className="whitespace-pre-wrap">{turn.content}</p>
                        ) : showRawOutput ? (
                          <pre className="whitespace-pre-wrap font-mono text-[12.5px] leading-relaxed text-[#d9dde4]">
                            {turn.content}
                          </pre>
                        ) : (
                          <MarkdownOutput content={turn.content} />
                        )}
                      </div>
                    ))}
                    {streamOutput && (
                      <div
                        className="rounded-lg bg-[#0b0c0e] p-4"
                        style={{ boxShadow: "0 0 0 1px rgba(141,179,209,0.28)" }}
                      >
                        <div className="mb-1.5 font-mono text-[11px] text-[#8db3d1]">
                          streaming · {modelId}
                        </div>
                        {showRawOutput ? (
                          <pre className="whitespace-pre-wrap font-mono text-[12.5px] leading-relaxed text-[#d9dde4]">
                            {streamOutput}
                          </pre>
                        ) : (
                          <MarkdownOutput content={streamOutput} />
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>

            <section className="panel rounded-xl">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3">
                <span className="text-[12px] font-medium text-[#b4bac4]">Delegation trace</span>
                <div className="flex items-center gap-3">
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={startNewChat}
                      className="text-[12px] text-[#8b93a1] hover:text-[#f1f3f5]"
                    >
                      New thread ({history.length})
                    </button>
                  )}
                  <span className="font-mono text-[12px] tabular-nums text-[#8b93a1]">
                    {events.length} events
                  </span>
                </div>
              </div>
              <div className="max-h-72 divide-y divide-white/[0.05] overflow-auto font-mono text-[12px]">
                {events.length === 0 ? (
                  <div className="px-5 py-4 text-[#8b93a1]">Waiting for manifest load or execution…</div>
                ) : (
                  events.map((ev, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setExpandedEventIdx((cur) => (cur === i ? null : i))}
                      className="row-hover block w-full px-5 py-2 text-left text-[#8b93a1]"
                    >
                      <div>
                        <span className="text-[#f1f3f5]">{ev.type}</span>{" "}
                        {"message" in ev
                          ? ev.message
                          : "agent" in ev
                            ? `· ${ev.agent}`
                            : "origin" in ev
                              ? `· ${ev.origin}`
                              : ""}
                      </div>
                      {expandedEventIdx === i && (
                        <pre className="mt-1.5 overflow-x-auto rounded bg-[#0b0c0e] p-2 text-[11px] text-[#b4bac4]">
                          {JSON.stringify(ev, null, 2)}
                        </pre>
                      )}
                    </button>
                  ))
                )}
              </div>
            </section>

            {approvedOrigins.length > 0 && (
              <section className="panel rounded-xl px-5 py-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-[#b4bac4]">
                  <span>Approved origins</span>
                  <HelpCard
                    title="Cross-Origin Consent"
                    badge="WWAW"
                    body="External websites you explicitly allowed this tab to fetch manifests or peer networks from. Approvals live only in memory; click any origin pill to revoke it immediately."
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {approvedOrigins.map((origin) => (
                    <button
                      key={origin}
                      type="button"
                      onClick={() => setApprovedOrigins((prev) => prev.filter((o) => o !== origin))}
                      className="rounded-md bg-[#171a20] px-2.5 py-1 font-mono text-[12px] text-[#b4bac4] hover:text-[#e8a3a3]"
                      data-tooltip="Click to revoke origin"
                      aria-label={`Revoke origin ${origin}`}
                    >
                      {origin} ×
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {pendingConsent && (
        <div className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]">
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-in panel w-full max-w-[440px] rounded-xl bg-[#121418] p-6"
          >
            <div className="flex items-center gap-2 text-[#d8a75c]">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Origin consent required</h2>
            </div>
            <p className="body-copy mt-2.5 text-[13px] text-[#b4bac4]">
              Allow contacting{" "}
              <code className="rounded bg-[#0b0c0e] px-1.5 py-0.5 font-mono text-[12px] text-[#f1f3f5]">
                {pendingConsent.origin}
              </code>{" "}
              to {pendingConsent.reason.toLowerCase()}? API keys and private context are never forwarded.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  pendingConsent.resolve(false);
                  setPendingConsent(null);
                }}
                className="btn-secondary"
              >
                Deny
              </button>
              <button
                type="button"
                onClick={() => {
                  pendingConsent.resolve(true);
                  setPendingConsent(null);
                }}
                className="btn-primary"
              >
                Allow origin
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all Playground chat history?"
        description="This deletes all saved Playground conversations stored locally in this browser for your account."
        confirmLabel="Clear history"
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => {
          setConfirmClearAll(false);
          setThreads([]);
          savePlaygroundHistory(userId, []);
          startNewChat();
        }}
      />
    </div>
  );
}
