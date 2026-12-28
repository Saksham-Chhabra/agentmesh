import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  GitBranch,
  Plus,
  Save,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  api,
  ApiError,
  type ModelTier,
  type NetworkAgentNode,
  type NetworkDraftDefinition,
  type NetworkValidationResult,
  type PricingMode,
  type StoredNetwork,
  type Visibility,
} from "../api";
import { NetworkGraph } from "./NetworkGraph";

const DEFAULT_DRAFT: NetworkDraftDefinition = {
  frontAgent: "coordinator",
  tags: ["multi-agent"],
  license: "Apache-2.0",
  modelTier: "caller_default",
  temperature: 0.2,
  maxTokens: 4096,
  maxSteps: 25,
  maxIterations: 20,
  maxDelegationDepth: 3,
  maxExecutionSeconds: 120,
  maxAttempts: 2,
  maxBudgetMicrocredits: 0,
  commonReplacements: {},
  privateContextPolicy: "deny_by_default",
  peers: [],
  agents: [
    {
      name: "coordinator",
      description: "Front agent routing user tasks to specialist sub-agents",
      instructions:
        "Analyze incoming requests and delegate clearly scoped subtasks to your approved sub-agents.",
      command: "Begin orchestration and produce a structured final answer.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", description: "User request" } },
        required: ["query"],
      },
      outputSchema: null,
      modelTier: "caller_default",
      timeoutSeconds: 60,
      maxInvocations: 10,
      privateContextPolicy: "deny_by_default",
      privateContextKeys: [],
      mcpToolRefs: [],
      delegatesTo: ["researcher"],
      peerRefs: [],
    },
    {
      name: "researcher",
      description: "Gathers structured facts and synthesizes evidence",
      instructions: "Return concise, factual, verifiable findings without speculating.",
      command: "Gather and summarize supporting facts.",
      inputSchema: {
        type: "object",
        properties: { topic: { type: "string" } },
        required: ["topic"],
      },
      outputSchema: null,
      modelTier: "caller_default",
      timeoutSeconds: 45,
      maxInvocations: 6,
      privateContextPolicy: "deny_by_default",
      privateContextKeys: [],
      mcpToolRefs: [],
      delegatesTo: [],
      peerRefs: [],
    },
  ],
};

function downloadFile(filename: string, content: string, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function StudioView({
  initialNetwork,
  onSaved,
}: {
  initialNetwork: StoredNetwork | null;
  onSaved: (network: StoredNetwork) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(initialNetwork?.id ?? null);
  const [title, setTitle] = useState(initialNetwork?.title ?? "Research Mesh");
  const [slug, setSlug] = useState(initialNetwork?.slug ?? "research-mesh");
  const [description, setDescription] = useState(
    initialNetwork?.description ?? "Portable multi-agent research network (WWAW MVP 0.3).",
  );
  const [category, setCategory] = useState(initialNetwork?.category ?? "research");
  const [visibility, setVisibility] = useState<Visibility>(initialNetwork?.visibility ?? "public");
  const [pricingMode, setPricingMode] = useState<PricingMode>(initialNetwork?.pricingMode ?? "free_local");
  const [priceMicrocredits, setPriceMicrocredits] = useState(initialNetwork?.priceMicrocredits ?? 0);
  const [draft, setDraft] = useState<NetworkDraftDefinition>(
    initialNetwork?.draftDefinition ?? DEFAULT_DRAFT,
  );

  const [tab, setTab] = useState<"forms" | "graph" | "hocon">("forms");
  const [selectedAgent, setSelectedAgent] = useState<string>(
    (initialNetwork?.draftDefinition ?? DEFAULT_DRAFT).frontAgent,
  );

  const [hoconText, setHoconText] = useState(initialNetwork?.draftHocon ?? "");
  const [resolvedJson, setResolvedJson] = useState<Record<string, unknown> | null>(null);
  const [validation, setValidation] = useState<NetworkValidationResult | null>(
    initialNetwork?.lastValidation ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const activeAgent = draft.agents.find((a) => a.name === selectedAgent) ?? draft.agents[0];

  function updateAgent(name: string, patch: Partial<NetworkAgentNode>) {
    setDraft((prev) => ({
      ...prev,
      agents: prev.agents.map((a) => (a.name === name ? { ...a, ...patch } : a)),
    }));
  }

  function addAgent() {
    const idx = draft.agents.length + 1;
    const newName = `specialist_${idx}`;
    if (draft.agents.some((a) => a.name === newName)) return;
    const node: NetworkAgentNode = {
      name: newName,
      description: "Specialized sub-agent",
      instructions: "Complete the assigned subtask cleanly and return structured output.",
      command: "Execute assigned task.",
      inputSchema: { type: "object", properties: { task: { type: "string" } } },
      outputSchema: null,
      modelTier: "caller_default",
      timeoutSeconds: 60,
      maxInvocations: 8,
      privateContextPolicy: "deny_by_default",
      privateContextKeys: [],
      mcpToolRefs: [],
      delegatesTo: [],
      peerRefs: [],
    };
    setDraft((prev) => ({ ...prev, agents: [...prev.agents, node] }));
    setSelectedAgent(newName);
  }

  function removeAgent(name: string) {
    if (draft.agents.length <= 1) return;
    const remaining = draft.agents
      .filter((a) => a.name !== name)
      .map((a) => ({ ...a, delegatesTo: a.delegatesTo.filter((d) => d !== name) }));
    const nextFront = draft.frontAgent === name ? remaining[0]!.name : draft.frontAgent;
    setDraft((prev) => ({ ...prev, frontAgent: nextFront, agents: remaining }));
    setSelectedAgent(nextFront);
  }

  function toggleDelegation(sourceName: string, targetName: string) {
    if (sourceName === targetName) return;
    const source = draft.agents.find((a) => a.name === sourceName);
    if (!source) return;
    const exists = source.delegatesTo.includes(targetName);
    updateAgent(sourceName, {
      delegatesTo: exists
        ? source.delegatesTo.filter((t) => t !== targetName)
        : [...source.delegatesTo, targetName],
    });
  }

  async function saveAndCompile() {
    setSaving(true);
    setMessage(null);
    try {
      const res = editingId
        ? await api.updateNetwork(editingId, {
            title,
            description,
            category,
            visibility,
            pricingMode,
            priceMicrocredits,
            draftDefinition: draft,
          })
        : await api.createNetwork({
            slug,
            title,
            description,
            category,
            visibility,
            pricingMode,
            priceMicrocredits,
            draftDefinition: draft,
          });

      setEditingId(res.network.id);
      setHoconText(res.network.draftHocon ?? "");
      setResolvedJson(res.resolvedJson);
      setValidation(res.validation);
      onSaved(res.network);
      setMessage({
        tone: res.validation?.valid ? "ok" : "error",
        text: res.validation?.valid
          ? `Saved & compiled "${res.network.slug}" — valid Neuro SAN HOCON + JSON.`
          : "Draft saved with validation errors. Review issues below.",
      });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Failed to save network draft.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function compileRawHocon() {
    if (!hoconText.trim()) return;
    setCompiling(true);
    setMessage(null);
    try {
      const res = await api.compileHocon(hoconText, draft.maxDelegationDepth);
      setResolvedJson(res.resolvedJson);
      setValidation(res.validation);
      setMessage({
        tone: res.validation.valid ? "ok" : "error",
        text: res.validation.valid
          ? "HOCON compiled and passed schema, cycle, depth, and secret checks."
          : "HOCON validation reported errors.",
      });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Failed to compile HOCON.",
      });
    } finally {
      setCompiling(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Agent Studio
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Author Neuro SAN-compatible HOCON agent networks via structured forms, visual graph, or raw HOCON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void saveAndCompile()}
            disabled={saving}
            className="btn-primary disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Compiling..." : editingId ? "Save & Validate" : "Create Draft"}
          </button>
          {hoconText && (
            <button
              onClick={() => downloadFile(`${slug}.hocon`, hoconText)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> .hocon
            </button>
          )}
          {resolvedJson && (
            <button
              onClick={() =>
                downloadFile(`${slug}.network.json`, JSON.stringify(resolvedJson, null, 2), "application/json")
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> .network.json
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs ${
            message.tone === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}
        >
          {message.tone === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          {message.text}
        </div>
      )}

      {/* Network Metadata Strip */}
      <div className="grid gap-3 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Slug (immutable)">
          <input
            value={slug}
            disabled={Boolean(editingId)}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            className={`${inputCls} font-mono disabled:opacity-50`}
          />
        </Field>
        <Field label="Visibility">
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as Visibility)}
            className={inputCls}
          >
            <option value="public">public (open WWAW JSON)</option>
            <option value="discoverable">discoverable (indexed, gated)</option>
            <option value="private">private (auth only)</option>
          </select>
        </Field>
        <Field label="Pricing Mode">
          <select
            value={pricingMode}
            onChange={(e) => setPricingMode(e.target.value as PricingMode)}
            className={inputCls}
          >
            <option value="free_local">free_local (browser runtime)</option>
            <option value="per_execution">per_execution (hosted paid)</option>
            <option value="subscription">subscription (hosted)</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>
        <Field label="Category">
          <input value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Max Delegation Depth / Timeout (s)">
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={10}
              value={draft.maxDelegationDepth}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxDelegationDepth: Math.max(1, Number(e.target.value)) }))
              }
              className={`${inputCls} font-mono`}
            />
            <input
              type="number"
              min={5}
              max={600}
              value={draft.maxExecutionSeconds}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxExecutionSeconds: Math.max(5, Number(e.target.value)) }))
              }
              className={`${inputCls} font-mono`}
            />
          </div>
        </Field>
        {pricingMode !== "free_local" && (
          <Field label="Price (microcredits)">
            <input
              type="number"
              min={0}
              value={priceMicrocredits}
              onChange={(e) => setPriceMicrocredits(Math.max(0, Number(e.target.value)))}
              className={`${inputCls} font-mono`}
            />
          </Field>
        )}
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-zinc-800/80">
        <TabBtn active={tab === "forms"} onClick={() => setTab("forms")} icon={<Settings2 className="h-3.5 w-3.5" />}>
          Structured Editor
        </TabBtn>
        <TabBtn active={tab === "graph"} onClick={() => setTab("graph")} icon={<GitBranch className="h-3.5 w-3.5" />}>
          Visual Network Graph
        </TabBtn>
        <TabBtn active={tab === "hocon"} onClick={() => setTab("hocon")} icon={<Code2 className="h-3.5 w-3.5" />}>
          HOCON & Resolved JSON
        </TabBtn>
      </div>

      {tab === "graph" && (
        <NetworkGraph
          agents={draft.agents}
          frontAgent={draft.frontAgent}
          selectedName={selectedAgent}
          onSelect={(name) => {
            setSelectedAgent(name);
            setTab("forms");
          }}
        />
      )}

      {tab === "forms" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Agent Roster */}
          <div className="space-y-2 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-3 lg:col-span-3">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Agents ({draft.agents.length})
              </span>
              <button
                onClick={addAgent}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-800"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
            </div>
            {draft.agents.map((a) => {
              const isFront = a.name === draft.frontAgent;
              const isSelected = a.name === activeAgent?.name;
              return (
                <button
                  key={a.name}
                  onClick={() => setSelectedAgent(a.name)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition ${
                    isSelected
                      ? "border-indigo-500/60 bg-indigo-500/10 text-zinc-100"
                      : "border-zinc-800/70 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-medium">{a.name}</div>
                    <div className="truncate text-[10px] text-zinc-500">
                      {isFront ? "front_man · " : ""}
                      {a.delegatesTo.length} edges
                    </div>
                  </div>
                  {isFront && (
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-300">
                      FRONT
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Agent Inspector */}
          {activeAgent && (
            <div className="space-y-4 rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-5 lg:col-span-9">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 pb-3">
                <div>
                  <div className="font-mono text-sm font-semibold text-zinc-100">{activeAgent.name}</div>
                  <div className="text-[11px] text-zinc-500">
                    Model preference is decoupled from agent logic; active caller router always wins.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {draft.frontAgent !== activeAgent.name && (
                    <button
                      onClick={() => setDraft((p) => ({ ...p, frontAgent: activeAgent.name }))}
                      className="rounded-md border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20"
                    >
                      Set as front_man
                    </button>
                  )}
                  {draft.agents.length > 1 && (
                    <button
                      onClick={() => removeAgent(activeAgent.name)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 px-2.5 py-1 text-[11px] text-zinc-400 hover:border-rose-500/40 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Description">
                  <input
                    value={activeAgent.description}
                    onChange={(e) => updateAgent(activeAgent.name, { description: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Abstract Model Preference">
                  <select
                    value={activeAgent.modelTier}
                    onChange={(e) =>
                      updateAgent(activeAgent.name, { modelTier: e.target.value as ModelTier })
                    }
                    className={inputCls}
                  >
                    <option value="caller_default">caller_default (recommended)</option>
                    <option value="primary">primary (DeepSeek Flash V4)</option>
                    <option value="premium">premium (OpenAI OSS 120B)</option>
                    <option value="byok">byok (caller-supplied)</option>
                  </select>
                </Field>
              </div>

              <Field label="System Instructions">
                <textarea
                  rows={4}
                  value={activeAgent.instructions}
                  onChange={(e) => updateAgent(activeAgent.name, { instructions: e.target.value })}
                  className={`${inputCls} font-mono text-xs leading-relaxed`}
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Activation Command">
                  <input
                    value={activeAgent.command}
                    onChange={(e) => updateAgent(activeAgent.name, { command: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="MCP Tool Refs (comma-separated)">
                  <input
                    value={activeAgent.mcpToolRefs.join(", ")}
                    onChange={(e) =>
                      updateAgent(activeAgent.name, {
                        mcpToolRefs: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="web_fetch, docs_search"
                    className={`${inputCls} font-mono`}
                  />
                </Field>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-400">
                  Delegates To (Internal Sub-Agents)
                </span>
                <div className="flex flex-wrap gap-2">
                  {draft.agents
                    .filter((a) => a.name !== activeAgent.name)
                    .map((other) => {
                      const active = activeAgent.delegatesTo.includes(other.name);
                      return (
                        <button
                          key={other.name}
                          type="button"
                          onClick={() => toggleDelegation(activeAgent.name, other.name)}
                          className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                            active
                              ? "border-indigo-500/60 bg-indigo-500/20 text-indigo-200"
                              : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {other.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "hocon" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col rounded-xl border border-zinc-800/90 bg-zinc-950/80">
            <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-2.5">
              <span className="font-mono text-[11px] font-medium text-zinc-300">
                Neuro SAN HOCON Authoring
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => void compileRawHocon()}
                  disabled={compiling || !hoconText.trim()}
                  className="btn-primary min-h-[30px] px-2.5 text-[12px] disabled:opacity-50"
                >
                  {compiling ? "Compiling..." : "Compile & Validate"}
                </button>
                <button
                  onClick={() => void navigator.clipboard.writeText(hoconText)}
                  className="rounded border border-zinc-700 p-1 text-zinc-400 hover:text-zinc-100"
                  title="Copy HOCON"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <textarea
              rows={20}
              value={hoconText}
              onChange={(e) => setHoconText(e.target.value)}
              placeholder='Click "Create Draft" / "Save & Validate" to generate canonical HOCON, or paste Neuro SAN HOCON here.'
              className="flex-1 resize-none bg-transparent p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:outline-none"
            />
          </div>

          <div className="flex flex-col rounded-xl border border-zinc-800/90 bg-zinc-950/80">
            <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-2.5">
              <span className="font-mono text-[11px] font-medium text-zinc-300">
                Resolved Portable JSON (WWAW Artifact)
              </span>
              {validation?.checksumSha256 && (
                <span className="font-mono text-[10px] text-zinc-500">
                  sha256:{validation.checksumSha256.slice(0, 12)}
                </span>
              )}
            </div>
            <pre className="max-h-[460px] overflow-auto p-4 font-mono text-xs leading-relaxed text-indigo-200/90">
              {resolvedJson
                ? JSON.stringify(resolvedJson, null, 2)
                : "// Save or compile HOCON to inspect the resolved JSON network artifact."}
            </pre>
          </div>
        </div>
      )}

      {/* Validation Diagnostics */}
      {validation && (
        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              {validation.valid ? (
                <span className="text-emerald-300">✓ Valid network definition</span>
              ) : (
                <span className="text-rose-300">✕ Validation failed</span>
              )}
            </div>
            <div className="font-mono text-[11px] text-zinc-400">
              front_man: {validation.frontAgent ?? "none"} · agents: {validation.agentCount} · edges:{" "}
              {validation.edgeCount} · max_depth: {validation.maxDetectedDepth}
            </div>
          </div>
          {validation.issues.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-xs">
              {validation.issues.map((issue, idx) => (
                <li
                  key={`${issue.code}-${idx}`}
                  className={`rounded-md border px-3 py-1.5 font-mono text-[11px] ${
                    issue.severity === "error"
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  [{issue.code}] {issue.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const inputCls = "field-input";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
        active
          ? "border-indigo-500 text-zinc-100"
          : "border-transparent text-zinc-400 hover:text-zinc-200"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
