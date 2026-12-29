import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
  History,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  SendHorizontal,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  executeNetwork,
  loadWwawNetwork,
  type LoadedNetworkBundle,
  type RuntimeEvent,
  type RuntimeMessage,
} from "@agentmesh/browser-runtime";
import {
  api,
  formatCredits,
  type MarketplaceListingItem,
  type PlaygroundMessageRecord,
  type PlaygroundThreadSummary,
  type PublicUser,
} from "../api";
import { ConfirmDialog } from "./ConfirmDialog";
import { HelpCard } from "./HelpCard";
import { MarkdownOutput } from "./MarkdownOutput";

interface LocalMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  modelId: string | null;
  chargedMicrocredits: number | null;
  coveredBySubscription: boolean;
  createdAt: string;
  billingTooltip?: string;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function PlaygroundView({
  initialSlug,
  urlThreadId,
  onThreadUrlChange,
  onWalletChange,
  user,
  onRequestSignIn,
}: {
  initialSlug?: string | null;
  urlThreadId?: string | null;
  onThreadUrlChange?: (threadId: string | null, replace?: boolean) => void;
  onWalletChange?: () => void;
  user: PublicUser | null;
  onRequestSignIn?: () => void;
}) {
  // Layout toggles (desktop + mobile)
  const [showHistory, setShowHistory] = useState(true);
  const [showSettings, setShowSettings] = useState(true);

  // Account-backed chat history (server DB only — zero localStorage!)
  const [threads, setThreads] = useState<PlaygroundThreadSummary[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [activeThreadId, setActiveThreadId] = useState<string | null>(urlThreadId ?? null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Unified Agent & Runtime Settings
  const [mode, setMode] = useState<"browser" | "hosted">("browser");
  const [catalog, setCatalog] = useState<MarketplaceListingItem[]>([]);
  const [agentSlug, setAgentSlug] = useState(initialSlug ?? "");
  const [customAgentMode, setCustomAgentMode] = useState(false);
  const [manifestUrl, setManifestUrl] = useState(
    `${window.location.origin}/.well-known/agent-manifest.json`,
  );
  const [bundle, setBundle] = useState<LoadedNetworkBundle | null>(null);
  const [loadingNet, setLoadingNet] = useState(false);

  // Unified Model & Credentials (API keys kept strictly in React memory)
  const [hostedTier, setHostedTier] = useState<"primary" | "premium" | "byok">("primary");
  const [routerBaseUrl, setRouterBaseUrl] = useState("https://api.deepseek.com");
  const [modelId, setModelId] = useState("deepseek-flash");
  const [apiKey, setApiKey] = useState("");
  const [apiKeyOverride, setApiKeyOverride] = useState("");

  // Advanced Browser settings
  const [useStream, setUseStream] = useState(true);
  const [maxSteps, setMaxSteps] = useState(12);
  const [maxDepth, setMaxDepth] = useState(3);
  const [maxTokens, setMaxTokens] = useState(8000);
  const [approvedOrigins, setApprovedOrigins] = useState<string[]>([]);

  // Chat composer & live state
  const [draft, setDraft] = useState("");
  const [remoteInputSchema, setRemoteInputSchema] = useState<Record<string, unknown> | null>(null);
  const [inputMode, setInputMode] = useState<"text" | "form">("text");
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [streamOutput, setStreamOutput] = useState("");
  const [showRaw, setShowRaw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Developer trace (collapsed by default)
  const [events, setEvents] = useState<RuntimeEvent[]>([]);
  const [traceOpen, setTraceOpen] = useState(false);
  const [expandedEventIdx, setExpandedEventIdx] = useState<number | null>(null);
  const [lastHostedRaw, setLastHostedRaw] = useState<Record<string, unknown> | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const streamRafRef = useRef<number | null>(null);
  const pendingStreamRef = useRef<string>("");
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const autoLoadedSlugRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (streamRafRef.current !== null) {
        window.cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
    };
  }, []);

  const [pendingConsent, setPendingConsent] = useState<{
    origin: string;
    url: string;
    reason: string;
    resolve: (ok: boolean) => void;
  } | null>(null);

  // Load published marketplace catalog so users can pick an agent from a single dropdown
  useEffect(() => {
    let alive = true;
    void api
      .marketplace()
      .then((res) => {
        if (!alive) return;
        setCatalog(res.items);
        if (!initialSlug && res.items.length > 0 && !agentSlug) {
          const first = res.items[0]!;
          setAgentSlug(first.slug);
          setMode(
            first.executionBadge === "hosted_paid" || first.executionBadge === "hybrid"
              ? "hosted"
              : "browser",
          );
        }
      })
      .catch(() => {
        // catalog optional — users can still enter a custom slug
      });
    return () => {
      alive = false;
    };
  }, []);

  // Load account-synced threads when user signs in/out
  useEffect(() => {
    if (!user) {
      setThreads([]);
      setActiveThreadId(null);
      setHistoryError(null);
      return;
    }
    let alive = true;
    setThreadsLoading(true);
    setHistoryError(null);
    void api
      .playgroundThreads()
      .then((res) => {
        if (alive) setThreads(res.threads);
      })
      .catch((err) => {
        if (alive) setHistoryError(err instanceof Error ? err.message : "Could not load saved chats.");
      })
      .finally(() => {
        if (alive) setThreadsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  // Sync when URL thread ID changes (direct load, refresh, or browser Back/Forward)
  useEffect(() => {
    if (!urlThreadId) {
      if (activeThreadId !== null) {
        abortRef.current?.abort();
        setActiveThreadId(null);
        setMessages([]);
        setStreamOutput("");
        setEvents([]);
        setLastHostedRaw(null);
        setError(null);
      }
      return;
    }
    if (!user) return;
    if (urlThreadId === activeThreadId && messages.length > 0) return;

    let alive = true;
    setError(null);
    setStreamOutput("");
    setEvents([]);
    setLastHostedRaw(null);
    setActiveThreadId(urlThreadId);
    void api
      .playgroundThread(urlThreadId)
      .then((res) => {
        if (!alive) return;
        setMode(res.thread.mode);
        if (res.thread.networkSlug) setAgentSlug(res.thread.networkSlug);
        if (res.thread.manifestUrl) setManifestUrl(res.thread.manifestUrl);
        if (res.thread.modelId) setModelId(res.thread.modelId);
        setMessages(
          res.thread.messages.map((m: PlaygroundMessageRecord) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            modelId: m.modelId,
            chargedMicrocredits: m.chargedMicrocredits,
            coveredBySubscription: m.coveredBySubscription,
            createdAt: m.createdAt,
          })),
        );
      })
      .catch((err) => {
        if (!alive) return;
        setActiveThreadId(null);
        setMessages([]);
        setError(err instanceof Error ? err.message : "Could not open chat thread.");
        onThreadUrlChange?.(null, true);
      });
    return () => {
      alive = false;
    };
  }, [urlThreadId, user?.id]);

  // Apply initialSlug when jumping from Marketplace "Run"
  useEffect(() => {
    if (!initialSlug) return;
    setAgentSlug(initialSlug);
    setCustomAgentMode(false);
    const match = catalog.find((c) => c.slug === initialSlug);
    if (match?.executionBadge === "hosted_paid" || match?.executionBadge === "hybrid") {
      setMode("hosted");
    }
  }, [initialSlug, catalog]);

  // Scroll smoothly when new turns arrive, instantaneously during SSE streaming
  // (avoids queuing hundreds of competing smooth-scroll animations per second).
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: streamOutput ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, streamOutput, running]);

  const filteredThreads = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) => t.title.toLowerCase().includes(q) || t.networkSlug.toLowerCase().includes(q),
    );
  }, [threads, historyQuery]);

  const selectedCatalogItem = useMemo(
    () => catalog.find((c) => c.slug === agentSlug) ?? null,
    [catalog, agentSlug],
  );

  // Fetch public front-agent input schema for Hosted/Marketplace agents
  useEffect(() => {
    const slug = agentSlug.trim();
    if (!slug) {
      setRemoteInputSchema(null);
      return;
    }
    let alive = true;
    void api
      .marketplaceDetail(slug)
      .then((res) => {
        if (!alive) return;
        setRemoteInputSchema(res.inputSchema ?? null);
      })
      .catch(() => {
        if (!alive) return;
        setRemoteInputSchema(null);
      });
    return () => {
      alive = false;
    };
  }, [agentSlug]);

  const activeInputSchema = useMemo<Record<string, unknown> | null>(() => {
    if (mode === "browser" && bundle?.networkName === agentSlug.trim()) {
      const params = bundle.network.tools[0]?.function?.parameters;
      if (params && typeof params === "object") return params as Record<string, unknown>;
    }
    return remoteInputSchema;
  }, [mode, bundle, agentSlug, remoteInputSchema]);

  const schemaFields = useMemo(() => {
    if (!activeInputSchema) return [];
    const props =
      activeInputSchema.properties && typeof activeInputSchema.properties === "object"
        ? (activeInputSchema.properties as Record<string, Record<string, unknown>>)
        : {};
    const req = new Set(
      Array.isArray(activeInputSchema.required) ? activeInputSchema.required.map(String) : [],
    );
    return Object.entries(props).map(([name, def]) => ({
      name,
      type: typeof def?.type === "string" ? def.type : "string",
      description: typeof def?.description === "string" ? def.description : "",
      required: req.has(name),
    }));
  }, [activeInputSchema]);

  // Reset structured form values when switching agents
  useEffect(() => {
    setFormValues({});
    if (schemaFields.length === 0) setInputMode("text");
  }, [agentSlug, schemaFields.length]);

  // Auto-load same-origin public agent bundle once when selected in Browser mode
  useEffect(() => {
    if (mode !== "browser" || !agentSlug.trim() || customAgentMode) return;
    if (bundle?.networkName === agentSlug.trim()) return;
    if (autoLoadedSlugRef.current === agentSlug.trim()) return;
    let isSameOrigin = false;
    try {
      isSameOrigin = new URL(manifestUrl).origin === window.location.origin;
    } catch {
      isSameOrigin = false;
    }
    if (!isSameOrigin) return;
    autoLoadedSlugRef.current = agentSlug.trim();
    void loadNetwork(agentSlug.trim(), manifestUrl);
  }, [mode, agentSlug, customAgentMode, manifestUrl]);

  function requestConsent(req: { origin: string; url: string; reason: string }): Promise<boolean> {
    if (approvedOrigins.includes(req.origin)) return Promise.resolve(true);
    return new Promise((resolve) => {
      setPendingConsent({
        ...req,
        resolve: (ok) => {
          if (ok) {
            setApprovedOrigins((prev) => (prev.includes(req.origin) ? prev : [...prev, req.origin]));
          }
          resolve(ok);
        },
      });
    });
  }

  async function loadNetwork(slugOverride?: string, manifestOverride?: string) {
    const targetSlug = (slugOverride ?? agentSlug).trim();
    const targetManifest = (manifestOverride ?? manifestUrl).trim();
    if (!targetManifest) {
      setError("Enter a manifest URL in Chat Settings → Advanced.");
      return;
    }
    setLoadingNet(true);
    setError(null);
    setEvents([]);
    setBundle(null);
    try {
      const loaded = await loadWwawNetwork({
        manifestUrlOrOrigin: targetManifest,
        networkName: targetSlug || undefined,
        sameOrigin: window.location.origin,
        onOriginConsent: requestConsent,
        onEvent: (ev) => setEvents((prev) => [...prev.slice(-100), ev]),
      });
      setBundle(loaded);
      if (!targetSlug) setAgentSlug(loaded.networkName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load agent network.");
    } finally {
      setLoadingNet(false);
    }
  }

  function startNewChat() {
    abortRef.current?.abort();
    setActiveThreadId(null);
    setMessages([]);
    setStreamOutput("");
    setEvents([]);
    setLastHostedRaw(null);
    setError(null);
    setDraft("");
    onThreadUrlChange?.(null);
  }

  function openThread(summary: PlaygroundThreadSummary) {
    setError(null);
    setStreamOutput("");
    setEvents([]);
    setLastHostedRaw(null);
    setMode(summary.mode);
    if (summary.networkSlug) setAgentSlug(summary.networkSlug);
    if (summary.manifestUrl) setManifestUrl(summary.manifestUrl);
    if (summary.modelId) setModelId(summary.modelId);
    onThreadUrlChange?.(summary.id);
  }

  async function deleteThread(threadId: string) {
    try {
      await api.playgroundDeleteThread(threadId);
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) startNewChat();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not delete chat.");
    }
  }

  async function clearAllThreads() {
    setConfirmClearAll(false);
    try {
      await api.playgroundClearThreads();
      setThreads([]);
      startNewChat();
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not clear history.");
    }
  }

  async function persistTurnToAccount(payload: {
    mode: "browser" | "hosted";
    networkSlug: string;
    manifestUrl: string;
    modelId: string;
    userPrompt: string;
    assistantOutput: string;
    chargedMicrocredits: number | null;
    coveredBySubscription: boolean;
  }) {
    if (!user) return;
    try {
      const res = await api.playgroundSaveTurn({
        threadId: activeThreadId ?? undefined,
        mode: payload.mode,
        networkSlug: payload.networkSlug,
        manifestUrl: payload.manifestUrl,
        modelId: payload.modelId,
        userPrompt: payload.userPrompt,
        assistantOutput: payload.assistantOutput,
        chargedMicrocredits: payload.chargedMicrocredits,
        coveredBySubscription: payload.coveredBySubscription,
      });
      const wasNew = !activeThreadId;
      setActiveThreadId(res.thread.id);
      if (wasNew) {
        onThreadUrlChange?.(res.thread.id, true);
      }
      const summary: PlaygroundThreadSummary = {
        id: res.thread.id,
        title: res.thread.title,
        mode: res.thread.mode,
        networkSlug: res.thread.networkSlug,
        manifestUrl: res.thread.manifestUrl,
        modelId: res.thread.modelId,
        messageCount: res.thread.messageCount,
        createdAt: res.thread.createdAt,
        updatedAt: res.thread.updatedAt,
      };
      setThreads((prev) => [summary, ...prev.filter((t) => t.id !== summary.id)]);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? `Reply completed, but saving to history failed: ${err.message}` : "Could not save chat.",
      );
    }
  }

  async function handleSend() {
    let promptText = draft.trim();
    if (inputMode === "form" && schemaFields.length > 0) {
      const missing = schemaFields.filter((f) => f.required && !(formValues[f.name] ?? "").trim());
      if (missing.length > 0) {
        setError(`Fill required input field(s): ${missing.map((m) => m.name).join(", ")}.`);
        return;
      }
      const payload: Record<string, unknown> = {};
      for (const f of schemaFields) {
        const raw = (formValues[f.name] ?? "").trim();
        if (!raw) continue;
        if (f.type === "number" || f.type === "integer") {
          const num = Number(raw);
          payload[f.name] = Number.isFinite(num) ? num : raw;
        } else if (f.type === "boolean") {
          payload[f.name] = raw === "true";
        } else if (f.type === "array" || f.type === "object") {
          try {
            payload[f.name] = JSON.parse(raw);
          } catch {
            setError(`Field "${f.name}" must be valid JSON.`);
            return;
          }
        } else {
          payload[f.name] = raw;
        }
      }
      promptText = JSON.stringify(payload, null, 2);
    }
    if (!promptText || running) return;
    setError(null);

    if (mode === "browser") {
      if (!bundle) {
        setError("Load an agent in Chat Settings before sending a message.");
        return;
      }
      if (!routerBaseUrl.trim() || !modelId.trim()) {
        setError("Set a Model ID and Base URL in Chat Settings.");
        return;
      }

      const now = new Date().toISOString();
      const priorHistory: RuntimeMessage[] = messages.map((m) => ({ role: m.role, content: m.content }));
      const userMsg: LocalMessage = {
        id: makeLocalId("u"),
        role: "user",
        content: promptText,
        modelId: null,
        chargedMicrocredits: null,
        coveredBySubscription: false,
        createdAt: now,
      };
      setMessages((prev) => [...prev, userMsg]);
      setDraft("");
      setRunning(true);
      setStreamOutput("");
      setEvents([]);
      const controller = new AbortController();
      abortRef.current = controller;

      let receivedChunk = false;
      let accumulated = "";
      pendingStreamRef.current = "";
      const flushStream = () => {
        streamRafRef.current = null;
        setStreamOutput(pendingStreamRef.current);
      };
      try {
        const result = await executeNetwork(bundle, {
          userInput: promptText,
          sameOrigin: window.location.origin,
          history: priorHistory,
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
              pendingStreamRef.current = accumulated;
              if (streamRafRef.current === null) {
                streamRafRef.current = window.requestAnimationFrame(flushStream);
              }
            }
          },
        });
        if (streamRafRef.current !== null) {
          window.cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        const finalReply = receivedChunk ? accumulated : result.finalOutput;
        pendingStreamRef.current = "";
        setStreamOutput("");
        setMessages((prev) => [
          ...prev,
          {
            id: makeLocalId("a"),
            role: "assistant",
            content: finalReply,
            modelId: modelId.trim(),
            chargedMicrocredits: null,
            coveredBySubscription: false,
            createdAt: new Date().toISOString(),
          },
        ]);
        await persistTurnToAccount({
          mode: "browser",
          networkSlug: bundle.networkName,
          manifestUrl,
          modelId: modelId.trim(),
          userPrompt: promptText,
          assistantOutput: finalReply,
          chargedMicrocredits: null,
          coveredBySubscription: false,
        });
      } catch (err) {
        if (streamRafRef.current !== null) {
          window.cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        pendingStreamRef.current = "";
        setStreamOutput("");
        // Keep the user's draft back so they never lose what they typed
        setDraft(promptText);
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
        setError(err instanceof Error ? err.message : "Browser runtime execution failed.");
      } finally {
        setRunning(false);
        abortRef.current = null;
      }
      return;
    }

    // Hosted mode (uses signed-in account automatically — zero manual token pasting!)
    if (!user) {
      setError("Sign in to run Hosted agents.");
      return;
    }
    if (!agentSlug.trim()) {
      setError("Select or enter an agent slug in Chat Settings.");
      return;
    }
    if (hostedTier === "byok" && (!routerBaseUrl.trim() || !modelId.trim())) {
      setError("Enter a Base URL and Model ID in Chat Settings for BYOK tier.");
      return;
    }

    const now = new Date().toISOString();
    const userMsg: LocalMessage = {
      id: makeLocalId("u"),
      role: "user",
      content: promptText,
      modelId: null,
      chargedMicrocredits: null,
      coveredBySubscription: false,
      createdAt: now,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setRunning(true);
    setLastHostedRaw(null);

    try {
      const json = await api.playgroundExecuteHosted({
        networkSlug: agentSlug.trim(),
        input: promptText,
        modelTier: hostedTier,
        ...(apiKeyOverride.trim().length >= 16 ? { apiKeyOverride: apiKeyOverride.trim() } : {}),
        ...(hostedTier === "byok"
          ? {
              byok: {
                baseUrl: routerBaseUrl.trim(),
                modelId: modelId.trim(),
                ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
              },
            }
          : {}),
      });
      setLastHostedRaw(json);
      const outputText = String(json.output ?? "");
      const billingObj = json.billing as
        | {
            chargedMicrocredits?: number;
            coveredBySubscription?: boolean;
            refundedHoldMicrocredits?: number;
            breakdown?: {
              inputTokens?: number;
              outputTokens?: number;
              complexityMultiplier?: number;
              platformComputeFeeMicrocredits?: number;
              creatorFeeMicrocredits?: number;
            };
          }
        | undefined;
      const charged =
        typeof billingObj?.chargedMicrocredits === "number" ? billingObj.chargedMicrocredits : null;
      const covered = Boolean(billingObj?.coveredBySubscription);
      const usedModel = String(json.modelId ?? hostedTier);
      const bd = billingObj?.breakdown;
      const billingTooltip = bd
        ? `${bd.inputTokens ?? 0} in / ${bd.outputTokens ?? 0} out tok · ${bd.complexityMultiplier ?? 1}× task · compute ${formatCredits(bd.platformComputeFeeMicrocredits ?? 0)} + creator ${formatCredits(bd.creatorFeeMicrocredits ?? 0)}${billingObj?.refundedHoldMicrocredits ? ` · refunded hold ${formatCredits(billingObj.refundedHoldMicrocredits)}` : ""}`
        : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: makeLocalId("a"),
          role: "assistant",
          content: outputText,
          modelId: usedModel,
          chargedMicrocredits: charged,
          coveredBySubscription: covered,
          createdAt: new Date().toISOString(),
          billingTooltip,
        },
      ]);
      await persistTurnToAccount({
        mode: "hosted",
        networkSlug: agentSlug.trim(),
        manifestUrl: "",
        modelId: usedModel,
        userPrompt: promptText,
        assistantOutput: outputText,
        chargedMicrocredits: charged,
        coveredBySubscription: covered,
      });
      onWalletChange?.();
    } catch (err) {
      setDraft(promptText);
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setError(err instanceof Error ? err.message : "Hosted execution failed.");
    } finally {
      setRunning(false);
    }
  }

  // Clear readiness status for header pill + composer hint
  const readiness = useMemo<{ ok: boolean; label: string; hint: string }>(() => {
    if (mode === "browser") {
      if (!bundle) {
        return {
          ok: false,
          label: "Not loaded",
          hint: "Pick an agent and click Load in Chat Settings.",
        };
      }
      if (!apiKey.trim()) {
        return {
          ok: true,
          label: "No key",
          hint: "Add an API key in Chat Settings if your endpoint requires one.",
        };
      }
      return { ok: true, label: "Ready", hint: "Enter to send · Shift+Enter for new line" };
    }
    if (!user) {
      return {
        ok: false,
        label: "Sign in needed",
        hint: "Sign in to chat with Hosted agents and save history.",
      };
    }
    if (!agentSlug.trim()) {
      return { ok: false, label: "Pick agent", hint: "Choose an agent in Chat Settings." };
    }
    if (hostedTier === "byok" && !apiKey.trim()) {
      return {
        ok: false,
        label: "Needs key",
        hint: "Enter your BYOK API key in Chat Settings.",
      };
    }
    return { ok: true, label: "Ready", hint: "Enter to send · Shift+Enter for new line" };
  }, [mode, bundle, apiKey, user, agentSlug, hostedTier]);

  const canSend =
    (inputMode === "form" && schemaFields.length > 0
      ? schemaFields.every((f) => !f.required || Boolean((formValues[f.name] ?? "").trim()))
      : Boolean(draft.trim())) &&
    !running &&
    (mode === "browser" ? Boolean(bundle) : Boolean(user && agentSlug.trim()));

  const needsByokFields = mode === "browser" || hostedTier === "byok";

  function handleSelectAgent(value: string) {
    if (value === "__custom__") {
      setCustomAgentMode(true);
      return;
    }
    setCustomAgentMode(false);
    setAgentSlug(value);
    autoLoadedSlugRef.current = null;
    const item = catalog.find((c) => c.slug === value);
    if (item) {
      if (item.executionBadge === "hosted_paid" || item.executionBadge === "hybrid") setMode("hosted");
      else if (item.executionBadge === "browser_public") setMode("browser");
    }
    if (bundle && bundle.networkName !== value) {
      setBundle(null);
    }
  }

  async function copyReply(id: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore clipboard denial
    }
  }

  return (
    <div className="animate-view-in flex flex-col gap-4">
      {/* Clean Page Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="display-title text-[26px] font-semibold text-[#f1f3f5]">Playground</h1>
          <p className="body-copy mt-0.5 text-[13px] text-[#8b93a1]">
            Chat with any published agent. History saves to your account; settings stay in their own panel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="btn-secondary min-h-[34px] px-3 text-[12px]"
            aria-pressed={showHistory}
            data-tooltip={showHistory ? "Hide History box" : "Show History box"}
          >
            {showHistory ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
            History
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="btn-secondary min-h-[34px] px-3 text-[12px]"
            aria-pressed={showSettings}
            data-tooltip={showSettings ? "Hide Chat Settings box" : "Show Chat Settings box"}
          >
            {showSettings ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            Settings
          </button>
        </div>
      </header>

      {/* Three Distinct Boxes: History | Chat | Chat Settings */}
      <div className="flex flex-col gap-4 lg:h-[calc(100vh-148px)] lg:min-h-[560px] lg:flex-row">
        {/* BOX 1: HISTORY (Account-synced) */}
        {showHistory && (
          <aside
            aria-label="Chat history"
            className="panel flex flex-col overflow-hidden rounded-xl lg:w-[252px] lg:shrink-0"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#f1f3f5]">
                <History className="h-3.5 w-3.5 text-[#8b93a1]" />
                <span>History</span>
                {user && (
                  <span className="font-mono text-[11px] font-normal tabular-nums text-[#8b93a1]">
                    {threads.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#f1f3f5] lg:hidden"
                aria-label="Close history panel"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 p-3">
              <button type="button" onClick={startNewChat} className="btn-primary w-full min-h-[34px] text-[13px]">
                <MessageSquarePlus className="h-3.5 w-3.5" />
                New chat
              </button>

              {user && threads.length > 3 && (
                <input
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Search chats…"
                  className="field-input min-h-[32px] text-[12px]"
                  aria-label="Search saved chats"
                />
              )}
            </div>

            <div className="min-h-[120px] flex-1 overflow-y-auto px-2 pb-2">
              {!user ? (
                <div className="mx-1 rounded-lg bg-[#0e1013] p-3.5 text-center">
                  <p className="text-[12px] leading-relaxed text-[#b4bac4]">
                    Sign in to save your conversations to your account across devices.
                  </p>
                  {onRequestSignIn && (
                    <button
                      type="button"
                      onClick={onRequestSignIn}
                      className="btn-secondary mt-3 min-h-[32px] w-full text-[12px]"
                    >
                      Sign in
                    </button>
                  )}
                </div>
              ) : threadsLoading ? (
                <div className="flex items-center gap-2 px-3 py-4 text-[12px] text-[#8b93a1]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading account history…
                </div>
              ) : filteredThreads.length === 0 ? (
                <p className="px-3 py-4 text-[12px] leading-relaxed text-[#8b93a1]">
                  {historyQuery.trim()
                    ? "No chats match your search."
                    : "No saved chats yet. Send a message to start your first thread."}
                </p>
              ) : (
                <div className="space-y-1">
                  {filteredThreads.map((t) => {
                    const active = t.id === activeThreadId;
                    return (
                      <div
                        key={t.id}
                        className={`group flex items-center gap-1 rounded-lg px-2.5 py-2 transition-colors duration-150 ${
                          active
                            ? "bg-[#1d2128] text-[#f1f3f5]"
                            : "text-[#b4bac4] hover:bg-white/[0.04]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openThread(t)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[12.5px] font-medium">{t.title}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-[#8b93a1]">
                            <span className="truncate">{t.networkSlug || "agent"}</span>
                            <span>·</span>
                            <span className="shrink-0">{t.mode === "hosted" ? "Hosted" : "Browser"}</span>
                            <span>·</span>
                            <span className="shrink-0">{formatRelativeTime(t.updatedAt)}</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteThread(t.id)}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8b93a1] opacity-70 transition-opacity hover:bg-white/[0.08] hover:text-[#e27d7d] focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"
                          aria-label={`Delete chat ${t.title}`}
                          data-tooltip="Delete chat"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {historyError && (
                <div className="mx-1 mt-2 rounded-lg bg-[#e27d7d]/10 px-3 py-2 text-[11.5px] text-[#e8a3a3]">
                  {historyError}
                </div>
              )}
            </div>

            {user && (
              <div className="flex items-center justify-between border-t border-white/[0.06] px-3.5 py-2.5 text-[11px] text-[#8b93a1]">
                <span className="truncate" data-tooltip={user.email}>
                  Synced to account
                </span>
                {threads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="shrink-0 text-[#e8a3a3] hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>
            )}
          </aside>
        )}

        {/* BOX 2: CHAT (Primary spacious conversation panel) */}
        <section
          aria-label="Chat conversation"
          className="panel flex min-h-[480px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl"
        >
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-5 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="truncate text-[14px] font-semibold text-[#f1f3f5]">
                {agentSlug.trim() || "Select an agent"}
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] text-[#b4bac4]"
                style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
              >
                {mode === "browser" ? (
                  <>
                    <Globe className="h-3 w-3" /> Browser
                  </>
                ) : (
                  <>
                    <Server className="h-3 w-3" /> Hosted
                  </>
                )}
              </span>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] ${
                  readiness.ok
                    ? "bg-[#5cd68d]/10 text-[#8be0ad]"
                    : "bg-[#d8a75c]/10 text-[#e6be7d]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    readiness.ok ? "bg-[#5cd68d]" : "bg-[#d8a75c]"
                  }`}
                />
                {readiness.label}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {(messages.length > 0 || streamOutput) && (
                <button
                  type="button"
                  onClick={() => setShowRaw((v) => !v)}
                  className="rounded-md px-2.5 py-1 font-mono text-[11.5px] text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#f1f3f5]"
                >
                  {showRaw ? "Markdown" : "Raw"}
                </button>
              )}
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-5 py-5">
            {messages.length === 0 && !streamOutput && !running ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                <div
                  className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#171a20] text-[#b4bac4]"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                >
                  {mode === "browser" ? (
                    <Globe className="h-5 w-5" />
                  ) : (
                    <Server className="h-5 w-5" />
                  )}
                </div>
                <h2 className="text-[15px] font-semibold text-[#f1f3f5]">
                  {agentSlug.trim() ? `Chat with ${agentSlug.trim()}` : "Start a conversation"}
                </h2>
                <p className="mt-1.5 max-w-[44ch] text-[13px] leading-relaxed text-[#8b93a1]">
                  {readiness.ok
                    ? mode === "browser"
                      ? "Runs directly in your browser using your API key (0 Mesh Credits). Type a message below."
                      : "Runs on AgentMesh servers using your signed-in account. Type a message below."
                    : readiness.hint}
                </p>
                {!readiness.ok && mode === "hosted" && !user && onRequestSignIn && (
                  <button type="button" onClick={onRequestSignIn} className="btn-primary mt-4">
                    Sign in to continue
                  </button>
                )}
                {!readiness.ok && mode === "browser" && !showSettings && (
                  <button
                    type="button"
                    onClick={() => setShowSettings(true)}
                    className="btn-secondary mt-4"
                  >
                    Open Chat Settings
                  </button>
                )}
              </div>
            ) : (
              <div className="mx-auto max-w-[760px] space-y-5">
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div
                        className="max-w-[82%] rounded-2xl rounded-br-md bg-[#1d2128] px-4 py-2.5 text-[13.5px] leading-relaxed text-[#f1f3f5]"
                        style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.07)" }}
                      >
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="space-y-1.5">
                      <div
                        className="rounded-2xl rounded-bl-md bg-[#0e1013] px-4 py-3.5"
                        style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                      >
                        {showRaw ? (
                          <pre className="whitespace-pre-wrap font-mono text-[12.5px] leading-relaxed text-[#d9dde4]">
                            {msg.content}
                          </pre>
                        ) : (
                          <MarkdownOutput content={msg.content} />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 px-1 font-mono text-[11px] text-[#8b93a1]">
                        <span>{msg.modelId ?? modelId}</span>
                        {msg.chargedMicrocredits !== null && (
                          <span
                            className="text-[#5cd68d]"
                            data-tooltip={msg.billingTooltip}
                          >
                            {formatCredits(msg.chargedMicrocredits)} MESH
                            {msg.coveredBySubscription ? " (subscription)" : ""}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void copyReply(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-[#f1f3f5]"
                          style={{ cursor: "copy" }}
                          data-tooltip="Copy reply"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-[#5cd68d]" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ),
                )}

                {streamOutput && (
                  <div className="space-y-1.5">
                    <div
                      className="rounded-2xl rounded-bl-md bg-[#0e1013] px-4 py-3.5"
                      style={{ boxShadow: "0 0 0 1px rgba(141,179,209,0.28)" }}
                    >
                      {showRaw ? (
                        <pre className="whitespace-pre-wrap font-mono text-[12.5px] leading-relaxed text-[#d9dde4]">
                          {streamOutput}
                        </pre>
                      ) : (
                        <MarkdownOutput content={streamOutput} />
                      )}
                    </div>
                    <div className="px-1 font-mono text-[11px] text-[#8db3d1]">
                      streaming · {modelId}
                    </div>
                  </div>
                )}

                {running && !streamOutput && (
                  <div className="flex items-center gap-2 px-1 text-[12.5px] text-[#8b93a1]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8db3d1]" />
                    {mode === "hosted"
                      ? `Running ${agentSlug || "agent"} on hosted runtime…`
                      : `Running ${agentSlug || "agent"} in your browser…`}
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Inline Error Banner */}
          {error && (
            <div
              role="alert"
              className="mx-4 mb-2 flex items-start justify-between gap-2 rounded-lg px-3.5 py-2.5 text-[12.5px] text-[#e8a3a3]"
              style={{
                backgroundColor: "rgba(226, 125, 125, 0.09)",
                boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
              }}
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e27d7d]" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="shrink-0 text-[#e8a3a3]/80 hover:text-[#f1f3f5]"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Composer Pinned at Bottom */}
          <div className="border-t border-white/[0.06] bg-[#0e1013]/60 p-3.5">
            {schemaFields.length > 0 && (
              <div className="mb-2 flex items-center justify-between gap-2 px-1">
                <span className="font-mono text-[11px] text-[#8b93a1]">
                  Expected input: {schemaFields.length} schema field{schemaFields.length === 1 ? "" : "s"}
                </span>
                <div
                  className="inline-flex rounded-md bg-[#0b0c0e] p-0.5"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                >
                  <button
                    type="button"
                    onClick={() => setInputMode("text")}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      inputMode === "text" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
                    }`}
                  >
                    Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("form")}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      inputMode === "form" ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#8b93a1] hover:text-[#b4bac4]"
                    }`}
                  >
                    Input form
                  </button>
                </div>
              </div>
            )}
            <div
              className="rounded-xl bg-[#16191f] p-2.5 focus-within:bg-[#1a1e25]"
              style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.12)" }}
            >
              {inputMode === "form" && schemaFields.length > 0 ? (
                <div className="grid gap-2 p-1 sm:grid-cols-2">
                  {schemaFields.map((field) => (
                    <label
                      key={field.name}
                      className={`space-y-1 ${field.type === "object" || field.type === "array" ? "sm:col-span-2" : ""}`}
                    >
                      <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#b4bac4]">
                        <span>{field.name}</span>
                        <span className="text-[#8b93a1]">({field.type})</span>
                        {field.required && <span className="text-[#e27d7d]">*</span>}
                      </span>
                      {field.type === "boolean" ? (
                        <select
                          value={formValues[field.name] ?? ""}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                          }
                          className="field-input min-h-[34px] text-[12px]"
                        >
                          <option value="">Select…</option>
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      ) : field.type === "object" || field.type === "array" ? (
                        <textarea
                          rows={2}
                          value={formValues[field.name] ?? ""}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                          }
                          placeholder={field.description || (field.type === "array" ? "[]" : "{}")}
                          className="field-input min-h-[56px] font-mono text-[12px]"
                        />
                      ) : (
                        <input
                          type={field.type === "number" || field.type === "integer" ? "number" : "text"}
                          value={formValues[field.name] ?? ""}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                          }
                          placeholder={field.description || `Enter ${field.name}…`}
                          className="field-input min-h-[34px] text-[12px]"
                        />
                      )}
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={
                    agentSlug.trim()
                      ? `Message ${agentSlug.trim()}…`
                      : "Select an agent in Chat Settings to start chatting…"
                  }
                  aria-label="Chat message"
                  className="w-full resize-none bg-transparent px-1.5 py-1 text-[13.5px] leading-relaxed text-[#f1f3f5] placeholder:text-[#6d7584] focus:outline-none"
                />
              )}
              <div className="mt-2 flex items-center justify-between gap-2 px-1">
                <span className={`text-[11.5px] ${readiness.ok ? "text-[#8b93a1]" : "text-[#e6be7d]"}`}>
                  {readiness.hint}
                </span>
                {running && mode === "browser" ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="btn-secondary min-h-[32px] px-3 text-[12.5px] text-[#e8a3a3]"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!canSend}
                    className="btn-primary min-h-[32px] px-3.5 text-[12.5px] disabled:opacity-40"
                  >
                    {running ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Sending
                      </>
                    ) : (
                      <>
                        <SendHorizontal className="h-3.5 w-3.5" />
                        Send
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Optional Collapsed Developer Trace */}
            {(events.length > 0 || lastHostedRaw) && (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() => setTraceOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8b93a1] hover:text-[#f1f3f5]"
                >
                  {traceOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  {events.length > 0
                    ? `Execution trace (${events.length} events)`
                    : Array.isArray((lastHostedRaw as { trace?: unknown[] } | null)?.trace) &&
                        ((lastHostedRaw as { trace: unknown[] }).trace.length > 0)
                      ? `Execution trace (${(lastHostedRaw as { trace: unknown[] }).trace.length} agent hops)`
                      : "Last hosted JSON response"}
                </button>
                {traceOpen && (
                  <div className="mt-2 max-h-48 overflow-auto rounded-lg bg-[#0b0c0e] p-2 font-mono text-[11.5px]">
                    {events.length > 0 ? (
                      <div className="divide-y divide-white/[0.05]">
                        {events.map((ev, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setExpandedEventIdx((cur) => (cur === i ? null : i))}
                            className="block w-full px-2 py-1.5 text-left text-[#8b93a1] hover:bg-white/[0.03]"
                          >
                            <span className="text-[#f1f3f5]">{ev.type}</span>{" "}
                            {"message" in ev
                              ? ev.message
                              : "agent" in ev
                                ? `· ${ev.agent}`
                                : "origin" in ev
                                  ? `· ${ev.origin}`
                                  : ""}
                            {expandedEventIdx === i && (
                              <pre className="mt-1 overflow-x-auto rounded bg-[#121418] p-2 text-[11px] text-[#b4bac4]">
                                {JSON.stringify(ev, null, 2)}
                              </pre>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <pre className="overflow-x-auto p-1 text-[#b4bac4]">
                        {JSON.stringify(lastHostedRaw, null, 2)}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* BOX 3: CHAT SETTINGS (Completely separated from chat) */}
        {showSettings && (
          <aside
            aria-label="Chat settings"
            className="panel flex flex-col overflow-hidden rounded-xl lg:w-[304px] lg:shrink-0"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#f1f3f5]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#8b93a1]" />
                <span>Chat Settings</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#f1f3f5] lg:hidden"
                aria-label="Close chat settings"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {/* 1. Runtime Mode */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#b4bac4]">
                  <span>Runtime</span>
                  <HelpCard
                    title="Browser vs. Hosted"
                    badge="Runtime"
                    body="Browser runs free inside your tab using your own API key (BYOK). Hosted runs on AgentMesh servers using your signed-in account, credits, or subscriptions."
                  />
                </div>
                <div
                  className="grid grid-cols-2 rounded-lg bg-[#0e1013] p-1"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                >
                  <button
                    type="button"
                    onClick={() => setMode("browser")}
                    className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md text-[12.5px] font-medium transition-colors duration-150 ${
                      mode === "browser"
                        ? "bg-[#1d2128] text-[#f1f3f5]"
                        : "text-[#8b93a1] hover:text-[#b4bac4]"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Browser
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("hosted")}
                    className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md text-[12.5px] font-medium transition-colors duration-150 ${
                      mode === "hosted"
                        ? "bg-[#1d2128] text-[#f1f3f5]"
                        : "text-[#8b93a1] hover:text-[#b4bac4]"
                    }`}
                  >
                    <Server className="h-3.5 w-3.5" />
                    Hosted
                  </button>
                </div>
                <p className="text-[11.5px] text-[#8b93a1]">
                  {mode === "browser"
                    ? "0 MESH · Runs in your browser with your own key."
                    : hostedTier === "byok"
                      ? "Your key pays the LLM; small routing fee (+ creator fee for non-owners)."
                      : "Charges live compute + margin (even for owners) + creator fee for non-owners."}
                </p>
              </div>

              {/* 2. Agent Selection */}
              <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
                <div className="text-[12px] font-medium text-[#b4bac4]">Agent</div>
                {catalog.length > 0 && !customAgentMode ? (
                  <select
                    value={selectedCatalogItem ? agentSlug : "__custom__"}
                    onChange={(e) => handleSelectAgent(e.target.value)}
                    className="field-input text-[12.5px]"
                    aria-label="Choose published agent"
                  >
                    {!selectedCatalogItem && agentSlug && (
                      <option value={agentSlug}>{agentSlug}</option>
                    )}
                    {catalog.map((item) => (
                      <option key={item.networkId} value={item.slug}>
                        {item.title} ({item.slug})
                      </option>
                    ))}
                    <option value="__custom__">Enter custom slug…</option>
                  </select>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      value={agentSlug}
                      onChange={(e) => {
                        setAgentSlug(e.target.value);
                        autoLoadedSlugRef.current = null;
                      }}
                      placeholder="e.g. research-mesh"
                      className="field-input font-mono text-[12px]"
                      aria-label="Agent slug"
                    />
                    {catalog.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCustomAgentMode(false)}
                        className="text-[11.5px] text-[#8db3d1] hover:underline"
                      >
                        Pick from marketplace list
                      </button>
                    )}
                  </div>
                )}

                {mode === "browser" ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void loadNetwork()}
                      disabled={loadingNet}
                      className="btn-secondary w-full min-h-[34px] text-[12.5px] disabled:opacity-50"
                    >
                      {loadingNet ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
                        </>
                      ) : bundle && bundle.networkName === agentSlug.trim() ? (
                        "Reload agent"
                      ) : (
                        "Load agent"
                      )}
                    </button>
                    {bundle && (
                      <div
                        className="flex items-start gap-2 rounded-lg px-3 py-2 text-[11.5px]"
                        style={{
                          backgroundColor: "rgba(92, 214, 141, 0.08)",
                          boxShadow: "0 0 0 1px rgba(92, 214, 141, 0.22)",
                        }}
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5cd68d]" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#f1f3f5]">
                            {bundle.networkName} v{bundle.version}
                          </div>
                          <div className="font-mono text-[11px] text-[#8b93a1]">
                            {bundle.network.tools.length} agent(s) ready
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg bg-[#0e1013] px-3 py-2 text-[11.5px] text-[#8b93a1]">
                    {user ? (
                      <span>
                        Authenticated automatically as{" "}
                        <span className="text-[#f1f3f5]">{user.displayName}</span>.
                      </span>
                    ) : (
                      <span>Sign in to execute hosted agents.</span>
                    )}
                  </div>
                )}

                {schemaFields.length > 0 && (
                  <div
                    className="space-y-1.5 rounded-lg bg-[#0e1013] px-3 py-2.5"
                    style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                  >
                    <div className="flex items-center justify-between text-[11.5px] font-medium text-[#b4bac4]">
                      <span>Input schema</span>
                      <span className="font-mono text-[10.5px] text-[#8b93a1]">
                        {schemaFields.length} field{schemaFields.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {schemaFields.map((f) => (
                        <div key={f.name} className="text-[11px] leading-snug">
                          <span className="font-mono text-[#f1f3f5]">{f.name}</span>{" "}
                          <span className="font-mono text-[#8b93a1]">({f.type})</span>
                          {f.required && <span className="ml-1 text-[#e27d7d]">required</span>}
                          {f.description && (
                            <div className="text-[#8b93a1]">{f.description}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Model & Credentials */}
              <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#b4bac4]">
                  <KeyRound className="h-3.5 w-3.5 text-[#8b93a1]" />
                  <span>Model</span>
                </div>

                {mode === "hosted" && (
                  <label className="block space-y-1">
                    <span className="text-[11.5px] text-[#8b93a1]">Hosted tier</span>
                    <select
                      value={hostedTier}
                      onChange={(e) => setHostedTier(e.target.value as typeof hostedTier)}
                      className="field-input text-[12.5px]"
                    >
                      <option value="primary">Primary (DeepSeek Flash V4)</option>
                      <option value="premium">Premium (OpenAI OSS 120B)</option>
                      <option value="byok">BYOK (Use my own key)</option>
                    </select>
                  </label>
                )}

                {needsByokFields && (
                  <div className="space-y-2.5">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRouterBaseUrl("https://api.deepseek.com");
                          setModelId("deepseek-flash");
                        }}
                        className="flex-1 rounded-md bg-[#171a20] px-2 py-1.5 text-[11.5px] text-[#b4bac4] hover:bg-[#1d2128] hover:text-[#f1f3f5]"
                        style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                      >
                        DeepSeek
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRouterBaseUrl("https://openrouter.ai/api/v1");
                          setModelId("openai/gpt-oss-120b");
                        }}
                        className="flex-1 rounded-md bg-[#171a20] px-2 py-1.5 text-[11.5px] text-[#b4bac4] hover:bg-[#1d2128] hover:text-[#f1f3f5]"
                        style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
                      >
                        OSS 120B
                      </button>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11.5px] text-[#8b93a1]">Model ID</span>
                      <input
                        value={modelId}
                        onChange={(e) => setModelId(e.target.value)}
                        className="field-input min-h-[34px] font-mono text-[12px]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11.5px] text-[#8b93a1]">API base URL</span>
                      <input
                        value={routerBaseUrl}
                        onChange={(e) => setRouterBaseUrl(e.target.value)}
                        className="field-input min-h-[34px] font-mono text-[12px]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="flex items-center gap-1.5 text-[11.5px] text-[#8b93a1]">
                        <span>API key (memory only)</span>
                        <HelpCard
                          title="Memory-only API Key"
                          badge="Security"
                          body="Your key stays strictly in memory for this tab session. It is never saved to your account, localStorage, or server logs."
                        />
                      </span>
                      <input
                        type="password"
                        autoComplete="off"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="sk-..."
                        className="field-input min-h-[34px] font-mono text-[12px]"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 4. Advanced (Collapsed by default) */}
              <details className="border-t border-white/[0.06] pt-4 text-[12px]">
                <summary className="cursor-pointer font-medium text-[#8b93a1] hover:text-[#f1f3f5]">
                  Advanced settings
                </summary>
                <div className="mt-3 space-y-3">
                  {mode === "browser" ? (
                    <>
                      <label className="block space-y-1">
                        <span className="text-[11.5px] text-[#8b93a1]">Manifest URL</span>
                        <input
                          value={manifestUrl}
                          onChange={(e) => setManifestUrl(e.target.value)}
                          className="field-input min-h-[34px] font-mono text-[11.5px]"
                        />
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#b4bac4]">
                        <input
                          type="checkbox"
                          checked={useStream}
                          onChange={(e) => setUseStream(e.target.checked)}
                          className="h-4 w-4 accent-[#f1f3f5]"
                        />
                        Stream responses
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-1 text-[11px] text-[#8b93a1]">
                          Steps
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={maxSteps}
                            onChange={(e) => setMaxSteps(Number(e.target.value))}
                            className="field-input min-h-[32px] px-2 font-mono text-[11.5px] tabular-nums"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[#8b93a1]">
                          Depth
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={maxDepth}
                            onChange={(e) => setMaxDepth(Number(e.target.value))}
                            className="field-input min-h-[32px] px-2 font-mono text-[11.5px] tabular-nums"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[#8b93a1]">
                          Tokens
                          <input
                            type="number"
                            min={256}
                            max={128000}
                            value={maxTokens}
                            onChange={(e) => setMaxTokens(Number(e.target.value))}
                            className="field-input min-h-[32px] px-2 font-mono text-[11.5px] tabular-nums"
                          />
                        </label>
                      </div>
                      {approvedOrigins.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-[#8b93a1]">Approved origins</div>
                          <div className="flex flex-wrap gap-1.5">
                            {approvedOrigins.map((origin) => (
                              <button
                                key={origin}
                                type="button"
                                onClick={() =>
                                  setApprovedOrigins((prev) => prev.filter((o) => o !== origin))
                                }
                                className="rounded bg-[#171a20] px-2 py-0.5 font-mono text-[11px] text-[#b4bac4] hover:text-[#e8a3a3]"
                                data-tooltip="Click to revoke"
                              >
                                {origin} ×
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <label className="block space-y-1">
                      <span className="text-[11.5px] text-[#8b93a1]">
                        Override API key (optional)
                      </span>
                      <input
                        type="password"
                        autoComplete="off"
                        value={apiKeyOverride}
                        onChange={(e) => setApiKeyOverride(e.target.value)}
                        placeholder="Leave blank to use your account"
                        className="field-input min-h-[34px] font-mono text-[11.5px]"
                      />
                    </label>
                  )}
                </div>
              </details>
            </div>
          </aside>
        )}
      </div>

      {/* Cross-origin consent dialog (portaled to document.body) */}
      {pendingConsent &&
        createPortal(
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
          </div>,
          document.body,
        )}

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all saved chats?"
        description="This permanently deletes all Playground conversations stored in your AgentMesh account."
        confirmLabel="Clear all"
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => void clearAllThreads()}
      />
    </div>
  );
}
