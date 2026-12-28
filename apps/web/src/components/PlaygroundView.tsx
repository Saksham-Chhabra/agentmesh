import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Globe, KeyRound, Play, Server, ShieldAlert, Square } from "lucide-react";
import {
  executeNetwork,
  loadWwawNetwork,
  type LoadedNetworkBundle,
  type RuntimeEvent,
} from "@agentmesh/browser-runtime";

export function PlaygroundView({ initialSlug }: { initialSlug?: string | null }) {
  const [mode, setMode] = useState<"browser" | "hosted">("browser");
  const [manifestUrl, setManifestUrl] = useState(
    `${window.location.origin}/.well-known/agent-manifest.json`,
  );
  const [networkName, setNetworkName] = useState(initialSlug ?? "");
  const [bundle, setBundle] = useState<LoadedNetworkBundle | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);

  // BYOK config kept STRICTLY in React memory (never sent to AgentMesh backend)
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
  const [events, setEvents] = useState<RuntimeEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [pendingConsent, setPendingConsent] = useState<{
    origin: string;
    url: string;
    reason: string;
    resolve: (ok: boolean) => void;
  } | null>(null);

  useEffect(() => {
    if (initialSlug) setNetworkName(initialSlug);
  }, [initialSlug]);

  function requestConsent(req: { origin: string; url: string; reason: string }): Promise<boolean> {
    return new Promise((resolve) => {
      setPendingConsent({ ...req, resolve });
    });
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

    let receivedChunk = false;
    try {
      const result = await executeNetwork(bundle, {
        userInput: prompt.trim(),
        sameOrigin: window.location.origin,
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
            setStreamOutput((prev) => prev + ev.delta);
          }
        },
      });
      if (!receivedChunk && result.finalOutput) {
        setStreamOutput(result.finalOutput);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Browser runtime execution failed.");
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Playground</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Execute public WWAW networks in your browser with caller-controlled routing.
          </p>
        </div>

        <div
          className="inline-flex rounded-lg bg-[#0e1013] p-1"
          style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
        >
          <button
            type="button"
            onClick={() => setMode("browser")}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
              mode === "browser" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Browser Local
          </button>
          <button
            type="button"
            onClick={() => setMode("hosted")}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
              mode === "hosted" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            Hosted Paid
          </button>
        </div>
      </header>

      {mode === "hosted" ? (
        <div className="panel space-y-3 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[#f1f3f5]">Authenticated Hosted Runtime</h2>
            <span className="font-mono text-[12px] text-[#5cd68d]">Phase 5 Active · :4100</span>
          </div>
          <p className="body-copy max-w-[68ch] text-[13px] text-[#8b93a1]">
            Execute private or metered networks through the isolated{" "}
            <code className="font-mono text-[12px] text-[#b4bac4]">apps/hosted-runtime</code> service
            (<code className="font-mono text-[12px] text-[#b4bac4]">POST /v1/execute</code>) with Bearer
            session authentication, atomic Mesh Credits reserve/capture/release, MCP JSON-Schema +
            write-confirmation checks (<code className="font-mono text-[12px] text-[#b4bac4]">/v1/mcp/validate-tool-call</code>),
            and platform-hosted DeepSeek Flash V4 / OSS 120B (or ephemeral <code className="font-mono text-[12px] text-[#b4bac4]">X-Byok-*</code> headers).
          </p>
          <p className="text-[12px] text-[#8b93a1]">
            Start it locally with <code className="font-mono text-[#b4bac4]">npm --workspace=@agentmesh/hosted-runtime run dev</code>.
            When provider env keys are unset, the service explicitly returns <code className="font-mono text-[#d8a75c]">503 MODEL_PROVIDER_UNAVAILABLE</code> and releases any credit hold.
          </p>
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
                <span className="text-[12px] text-[#8b93a1]">API key (memory only)</span>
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
              <div className="grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-3">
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

            <section className="panel rounded-xl">
              <div className="border-b border-white/[0.06] px-5 py-3 text-[12px] font-medium text-[#b4bac4]">
                Output
              </div>
              <pre className="min-h-[140px] whitespace-pre-wrap px-5 py-4 font-sans text-[14px] leading-relaxed text-[#f1f3f5]">
                {streamOutput || (
                  <span className="text-[13px] text-[#8b93a1]">
                    Load a published network and run a prompt with your BYOK router to stream real output.
                  </span>
                )}
              </pre>
            </section>

            <section className="panel rounded-xl">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3">
                <span className="text-[12px] font-medium text-[#b4bac4]">Delegation trace</span>
                <span className="font-mono text-[12px] tabular-nums text-[#8b93a1]">
                  {events.length} events
                </span>
              </div>
              <div className="max-h-64 divide-y divide-white/[0.05] overflow-auto font-mono text-[12px]">
                {events.length === 0 ? (
                  <div className="px-5 py-4 text-[#8b93a1]">Waiting for manifest load or execution…</div>
                ) : (
                  events.map((ev, i) => (
                    <div key={i} className="px-5 py-2 text-[#8b93a1]">
                      <span className="text-[#f1f3f5]">{ev.type}</span>{" "}
                      {"message" in ev
                        ? ev.message
                        : "agent" in ev
                          ? `· ${ev.agent}`
                          : "origin" in ev
                            ? `· ${ev.origin}`
                            : ""}
                    </div>
                  ))
                )}
              </div>
            </section>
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
    </div>
  );
}
