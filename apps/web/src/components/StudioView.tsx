import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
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
  type NetworkPeerLink,
  type NetworkValidationResult,
  type PricingMode,
  type PrivateContextPolicy,
  type StoredAgent,
  type StoredMcpIntegration,
  type StoredNetwork,
  type Visibility,
} from "../api";
import { HelpCard } from "./HelpCard";
import { NetworkGraph } from "./NetworkGraph";
import { SchemaBuilder } from "./SchemaBuilder";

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
  const [renameDraft, setRenameDraft] = useState<string>(
    (initialNetwork?.draftDefinition ?? DEFAULT_DRAFT).frontAgent,
  );

  const [hoconText, setHoconText] = useState(initialNetwork?.draftHocon ?? "");
  const [resolvedJson, setResolvedJson] = useState<Record<string, unknown> | null>(null);
  const [validation, setValidation] = useState<NetworkValidationResult | null>(
    initialNetwork?.lastValidation ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [savingToLib, setSavingToLib] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [savedAgents, setSavedAgents] = useState<StoredAgent[]>([]);
  const [mcpServers, setMcpServers] = useState<StoredMcpIntegration[]>([]);
  const [peerDraft, setPeerDraft] = useState<NetworkPeerLink>({
    alias: "",
    manifestUrl: "https://",
    networkName: "",
    description: "",
    requiresConsent: true,
  });
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    void api
      .listAgents()
      .then((res) => setSavedAgents(res.agents))
      .catch(() => {});
    void api
      .listMcpIntegrations()
      .then((res) => setMcpServers(res.integrations.filter((m) => m.status === "active")))
      .catch(() => {});
  }, []);

  const availableMcpTools = mcpServers.flatMap((srv) =>
    srv.approvedTools.map((tool) => ({
      ref: `${srv.name}:${tool}`,
      server: srv.name,
      tool,
    })),
  );

  function importSavedAgent(agent: StoredAgent) {
    if (draft.agents.some((a) => a.name === agent.name)) {
      setMessage({ tone: "error", text: `Agent "${agent.name}" is already in this network.` });
      return;
    }
    const node: NetworkAgentNode = {
      name: agent.name,
      description: agent.description || agent.displayName,
      instructions: agent.instructions,
      command: agent.command,
      inputSchema: agent.inputSchema,
      outputSchema: agent.outputSchema ?? null,
      modelTier: agent.modelTier,
      timeoutSeconds: agent.timeoutSeconds,
      maxInvocations: agent.maxInvocations,
      privateContextPolicy: agent.privateContextPolicy,
      privateContextKeys: agent.privateContextKeys,
      mcpToolRefs: agent.mcpToolRefs,
      delegatesTo: [],
      peerRefs: [],
    };
    setDraft((prev) => ({ ...prev, agents: [...prev.agents, node] }));
    setSelectedAgent(agent.name);
    setMessage({ tone: "ok", text: `Imported reusable agent "${agent.name}".` });
  }

  async function saveNodeToLibrary(agent: NetworkAgentNode) {
    setSavingToLib(true);
    setMessage(null);
    try {
      const res = await api.createAgent({
        name: agent.name,
        displayName: agent.name.replace(/[_-]/g, " "),
        description: agent.description,
        instructions: agent.instructions,
        command: agent.command,
        inputSchema: agent.inputSchema,
        outputSchema: agent.outputSchema ?? null,
        modelTier: agent.modelTier,
        timeoutSeconds: agent.timeoutSeconds,
        maxInvocations: agent.maxInvocations,
        privateContextPolicy: agent.privateContextPolicy,
        privateContextKeys: agent.privateContextKeys,
        mcpToolRefs: agent.mcpToolRefs,
        subAgentRefs: agent.delegatesTo,
      });
      setSavedAgents((prev) => [res.agent, ...prev]);
      setMessage({ tone: "ok", text: `Saved "${agent.name}" to your Reusable Agent Library.` });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof ApiError ? err.message : "Could not save agent to library.",
      });
    } finally {
      setSavingToLib(false);
    }
  }

  function addPeerLink() {
    if (!peerDraft.alias.trim() || !peerDraft.manifestUrl.trim() || !peerDraft.networkName.trim()) return;
    if (draft.peers.some((p) => p.alias === peerDraft.alias.trim())) return;
    setDraft((prev) => ({ ...prev, peers: [...prev.peers, { ...peerDraft, alias: peerDraft.alias.trim() }] }));
    setPeerDraft({ alias: "", manifestUrl: "https://", networkName: "", description: "", requiresConsent: true });
  }

  const activeAgent = draft.agents.find((a) => a.name === selectedAgent) ?? draft.agents[0];

  useEffect(() => {
    if (activeAgent) setRenameDraft(activeAgent.name);
  }, [activeAgent?.name]);

  function renameAgent(oldName: string, rawNewName: string) {
    const newName = rawNewName.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (!newName || newName.length < 2) {
      setMessage({ tone: "error", text: "Agent ID must be at least 2 characters (letters, numbers, _ or -)." });
      return;
    }
    if (newName === oldName) return;
    if (draft.agents.some((a) => a.name === newName)) {
      setMessage({ tone: "error", text: `Agent ID "${newName}" already exists in this network.` });
      return;
    }
    setDraft((prev) => ({
      ...prev,
      frontAgent: prev.frontAgent === oldName ? newName : prev.frontAgent,
      agents: prev.agents.map((a) => ({
        ...a,
        name: a.name === oldName ? newName : a.name,
        delegatesTo: a.delegatesTo.map((d) => (d === oldName ? newName : d)),
      })),
    }));
    setSelectedAgent(newName);
    setMessage({ tone: "ok", text: `Renamed agent "${oldName}" → "${newName}" and updated all links.` });
  }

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

  function toggleMcpTool(agent: NetworkAgentNode, toolRef: string) {
    const exists = agent.mcpToolRefs.includes(toolRef);
    updateAgent(agent.name, {
      mcpToolRefs: exists
        ? agent.mcpToolRefs.filter((t) => t !== toolRef)
        : [...agent.mcpToolRefs, toolRef],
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
    <div className="animate-view-in space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Agent Studio</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Author Neuro SAN-compatible HOCON agent networks via structured forms, visual graph, or raw HOCON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void saveAndCompile()}
            disabled={saving}
            className="btn-primary disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Compiling…" : editingId ? "Save & Validate" : "Create Draft"}
          </button>
          {hoconText && (
            <button
              type="button"
              onClick={() => downloadFile(`${slug}.hocon`, hoconText)}
              className="btn-secondary"
            >
              <Download className="h-3.5 w-3.5" /> .hocon
            </button>
          )}
          {resolvedJson && (
            <button
              type="button"
              onClick={() =>
                downloadFile(`${slug}.network.json`, JSON.stringify(resolvedJson, null, 2), "application/json")
              }
              className="btn-secondary"
            >
              <Download className="h-3.5 w-3.5" /> .network.json
            </button>
          )}
        </div>
      </header>

      {message && (
        <div
          className="flex items-center gap-2.5 rounded-xl px-4 py-3 text-[13px]"
          style={
            message.tone === "ok"
              ? {
                  backgroundColor: "rgba(92, 214, 141, 0.08)",
                  boxShadow: "0 0 0 1px rgba(92, 214, 141, 0.25)",
                  color: "#8be0ad",
                }
              : {
                  backgroundColor: "rgba(226, 125, 125, 0.08)",
                  boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
                  color: "#e8a3a3",
                }
          }
        >
          {message.tone === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5cd68d]" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#e27d7d]" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* Network Metadata Strip */}
      <section className="panel grid gap-3.5 rounded-xl p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="field-input" />
        </Field>
        <Field label="Slug (immutable)">
          <input
            value={slug}
            disabled={Boolean(editingId)}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            className="field-input font-mono disabled:opacity-50"
          />
        </Field>
        <Field label="Visibility">
          <select
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as Visibility)}
            className="field-input"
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
            className="field-input"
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
              className="field-input"
            />
          </Field>
        </div>
        <Field label="Category">
          <input value={category} onChange={(e) => setCategory(e.target.value)} className="field-input" />
        </Field>
        <Field label="Max Depth / Timeout (s)">
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={10}
              value={draft.maxDelegationDepth}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxDelegationDepth: Math.max(1, Number(e.target.value)) }))
              }
              className="field-input font-mono tabular-nums"
            />
            <input
              type="number"
              min={5}
              max={600}
              value={draft.maxExecutionSeconds}
              onChange={(e) =>
                setDraft((p) => ({ ...p, maxExecutionSeconds: Math.max(5, Number(e.target.value)) }))
              }
              className="field-input font-mono tabular-nums"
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
              className="field-input font-mono tabular-nums"
            />
          </Field>
        )}
      </section>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-white/[0.06]">
        <TabBtn
          active={tab === "forms"}
          onClick={() => setTab("forms")}
          icon={<Settings2 className="h-3.5 w-3.5" />}
        >
          Structured Editor
        </TabBtn>
        <TabBtn
          active={tab === "graph"}
          onClick={() => setTab("graph")}
          icon={<GitBranch className="h-3.5 w-3.5" />}
        >
          Visual Network Graph
        </TabBtn>
        <TabBtn
          active={tab === "hocon"}
          onClick={() => setTab("hocon")}
          icon={<Code2 className="h-3.5 w-3.5" />}
        >
          HOCON & Resolved JSON
        </TabBtn>
      </div>

      {tab === "graph" && (
        <NetworkGraph
          agents={draft.agents}
          frontAgent={draft.frontAgent}
          selectedName={selectedAgent}
          issues={validation?.issues ?? []}
          onSelect={(name) => setSelectedAgent(name)}
          onMoveNode={(name, position) => updateAgent(name, { position })}
          onToggleEdge={(source, target) => toggleDelegation(source, target)}
          onAutoLayout={() =>
            setDraft((prev) => ({
              ...prev,
              agents: prev.agents.map(({ position: _p, ...rest }) => rest),
            }))
          }
        />
      )}

      {tab === "forms" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Agent Roster */}
          <div className="panel space-y-2 rounded-xl p-3.5 lg:col-span-3">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-[12px] font-medium text-[#b4bac4]">Agents ({draft.agents.length})</span>
              <button
                type="button"
                onClick={addAgent}
                className="btn-secondary min-h-[28px] px-2 text-[12px]"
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
                  type="button"
                  onClick={() => setSelectedAgent(a.name)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "bg-[#1d2128] text-[#f1f3f5]"
                      : "bg-[#0e1013] text-[#8b93a1] hover:text-[#b4bac4]"
                  }`}
                  style={{
                    boxShadow: isSelected
                      ? "0 0 0 1px rgba(241,243,245,0.4)"
                      : "0 0 0 1px rgba(255,255,255,0.06)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[12px] font-medium">{a.name}</div>
                    <div className="truncate text-[12px] text-[#8b93a1]">
                      {a.delegatesTo.length} edge{a.delegatesTo.length === 1 ? "" : "s"}
                    </div>
                  </div>
                  {isFront && (
                    <span className="rounded bg-[#f1f3f5]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#f1f3f5]">
                      FRONT
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Agent Inspector */}
          {activeAgent && (
            <div className="panel space-y-5 rounded-xl p-5 lg:col-span-9">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-3.5">
                <div>
                  <div className="font-mono text-[15px] font-semibold text-[#f1f3f5]">{activeAgent.name}</div>
                  <div className="text-[12px] text-[#8b93a1]">
                    Model preference is decoupled from agent logic; active caller router always wins.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingToLib}
                    onClick={() => void saveNodeToLibrary(activeAgent)}
                    className="btn-secondary min-h-[32px] px-2.5 text-[12px] disabled:opacity-50"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    {savingToLib ? "Saving…" : "Save to Library"}
                  </button>
                  {draft.frontAgent !== activeAgent.name && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, frontAgent: activeAgent.name }))}
                      className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
                    >
                      Set as front_man
                    </button>
                  )}
                  {draft.agents.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeAgent(activeAgent.name)}
                      className="btn-secondary min-h-[32px] px-2.5 text-[12px] text-[#e8a3a3]"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Agent ID / Name (used in delegation & HOCON)">
                  <div className="flex gap-2">
                    <input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          renameAgent(activeAgent.name, renameDraft);
                        }
                      }}
                      className="field-input flex-1 font-mono"
                    />
                    <button
                      type="button"
                      disabled={renameDraft === activeAgent.name || renameDraft.length < 2}
                      onClick={() => renameAgent(activeAgent.name, renameDraft)}
                      className="btn-secondary shrink-0 disabled:opacity-40"
                    >
                      Rename
                    </button>
                  </div>
                </Field>
                <Field
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      Abstract Model Preference
                      <HelpCard
                        title="Model Preference (Caller Wins)"
                        badge="Routing"
                        body="Suggests a model tier for this agent when run on the Hosted Runtime. When a consumer executes a public network locally via BYOK, their own router always takes precedence."
                        example="caller_default → consumer's router"
                      />
                    </span>
                  }
                >
                  <select
                    value={activeAgent.modelTier}
                    onChange={(e) =>
                      updateAgent(activeAgent.name, { modelTier: e.target.value as ModelTier })
                    }
                    className="field-input"
                  >
                    <option value="caller_default">caller_default (recommended)</option>
                    <option value="primary">primary (DeepSeek Flash V4)</option>
                    <option value="premium">premium (OpenAI OSS 120B)</option>
                    <option value="byok">byok (caller-supplied)</option>
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Description">
                    <input
                      value={activeAgent.description}
                      onChange={(e) => updateAgent(activeAgent.name, { description: e.target.value })}
                      className="field-input"
                    />
                  </Field>
                </div>
                <Field label="Timeout (seconds)">
                  <input
                    type="number"
                    min={5}
                    max={600}
                    value={activeAgent.timeoutSeconds}
                    onChange={(e) =>
                      updateAgent(activeAgent.name, {
                        timeoutSeconds: Math.max(5, Math.min(600, Number(e.target.value) || 60)),
                      })
                    }
                    className="field-input font-mono tabular-nums"
                  />
                </Field>
                <Field label="Max Invocations">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={activeAgent.maxInvocations}
                    onChange={(e) =>
                      updateAgent(activeAgent.name, {
                        maxInvocations: Math.max(1, Math.min(100, Number(e.target.value) || 10)),
                      })
                    }
                    className="field-input font-mono tabular-nums"
                  />
                </Field>
              </div>

              <Field label="System Instructions">
                <textarea
                  rows={4}
                  value={activeAgent.instructions}
                  onChange={(e) => updateAgent(activeAgent.name, { instructions: e.target.value })}
                  className="field-input font-mono text-[12px] leading-relaxed"
                />
              </Field>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      Activation Command
                      <HelpCard
                        title="Activation Command"
                        badge="Neuro SAN"
                        body="The kickoff objective handed to this agent right when it starts running. Think of System Instructions as 'who you are & rules' and Activation Command as 'what to do first'."
                        example="Begin orchestration and produce a structured final answer."
                      />
                    </span>
                  }
                >
                  <input
                    value={activeAgent.command}
                    onChange={(e) => updateAgent(activeAgent.name, { command: e.target.value })}
                    className="field-input"
                  />
                </Field>
                <Field
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      MCP Tool Refs (comma-separated)
                      <HelpCard
                        title="MCP Tool References"
                        badge="Tools"
                        body="External tools approved in your Integrations tab that this agent is allowed to call. Format each entry as server-slug:tool_name."
                        example="github-mcp:list_issues, docs-mcp:search"
                      />
                    </span>
                  }
                >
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
                    placeholder="github-mcp:list_issues"
                    className="field-input font-mono"
                  />
                </Field>
              </div>

              {/* Approved MCP Tool Picker */}
              {availableMcpTools.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-[#b4bac4]">
                    Quick-attach approved MCP tools
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {availableMcpTools.map((item) => {
                      const attached = activeAgent.mcpToolRefs.includes(item.ref);
                      return (
                        <button
                          key={item.ref}
                          type="button"
                          onClick={() => toggleMcpTool(activeAgent, item.ref)}
                          className={`rounded-md px-2.5 py-1 font-mono text-[12px] transition-colors ${
                            attached
                              ? "bg-[#f1f3f5] text-[#0b0c0e]"
                              : "bg-[#171a20] text-[#b4bac4] hover:text-[#f1f3f5]"
                          }`}
                        >
                          {attached ? "✓ " : "+ "}
                          {item.ref}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-[12px] font-medium text-[#b4bac4]">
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
                          className={`rounded-md px-2.5 py-1 font-mono text-[12px] transition-colors ${
                            active
                              ? "bg-[#f1f3f5] text-[#0b0c0e]"
                              : "bg-[#171a20] text-[#b4bac4] hover:text-[#f1f3f5]"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {other.name}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Visual JSON Schema Builders & Private Context (sly_data) */}
              <div className="space-y-3 border-t border-white/[0.06] pt-4">
                <SchemaBuilder
                  label="Input JSON Schema"
                  value={activeAgent.inputSchema}
                  onChange={(next) =>
                    updateAgent(activeAgent.name, {
                      inputSchema: next ?? { type: "object", properties: {} },
                    })
                  }
                />
                <SchemaBuilder
                  label="Output JSON Schema (optional)"
                  value={activeAgent.outputSchema ?? null}
                  nullable
                  onChange={(next) => updateAgent(activeAgent.name, { outputSchema: next })}
                />
                <div
                  className="grid gap-3 rounded-lg bg-[#0e1013] p-3.5 sm:grid-cols-2"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                >
                  <Field
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        Private Context (sly_data) Policy
                        <HelpCard
                          title="Private Context (sly_data)"
                          badge="Security"
                          body="Out-of-band private metadata (tenant IDs, locales, internal IDs) kept separate from the chat prompt. deny_by_default strips all of it; cross-origin peer calls always strip sly_data completely."
                          example="deny_by_default = zero private leakage"
                        />
                      </span>
                    }
                  >
                    <select
                      value={activeAgent.privateContextPolicy}
                      onChange={(e) =>
                        updateAgent(activeAgent.name, {
                          privateContextPolicy: e.target.value as PrivateContextPolicy,
                        })
                      }
                      className="field-input"
                    >
                      <option value="deny_by_default">deny_by_default (strict)</option>
                      <option value="allowlist">allowlist (explicit keys only)</option>
                    </select>
                  </Field>
                  <Field
                    label={
                      <span className="inline-flex items-center gap-1.5">
                        Allowed sly_data Keys
                        <HelpCard
                          title="sly_data Allowlist"
                          body="Active only when policy is set to allowlist. Only keys listed here pass through within the same network; every other key is dropped."
                          example="tenant_id, user_locale, currency"
                        />
                      </span>
                    }
                  >
                    <input
                      value={activeAgent.privateContextKeys.join(", ")}
                      disabled={activeAgent.privateContextPolicy !== "allowlist"}
                      onChange={(e) =>
                        updateAgent(activeAgent.name, {
                          privateContextKeys: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="tenant_id, user_locale"
                      className="field-input font-mono disabled:opacity-50"
                    />
                  </Field>
                </div>
              </div>

              {savedAgents.length > 0 && (
                <div className="border-t border-white/[0.06] pt-4">
                  <span className="text-[12px] font-medium text-[#b4bac4]">Import from Agent Library</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {savedAgents.map((sa) => (
                      <button
                        key={sa.id}
                        type="button"
                        onClick={() => importSavedAgent(sa)}
                        className="btn-secondary min-h-[30px] px-2.5 font-mono text-[12px]"
                      >
                        + {sa.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Cross-Origin Peer Links (links.json) Editor */}
              <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
                <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#b4bac4]">
                  <span>
                    Cross-origin peer links (<code className="font-mono">links.json</code>)
                  </span>
                  <HelpCard
                    title="Cross-Origin Peer Links"
                    badge="WWAW"
                    body="Link to an agent network hosted on another website instead of copying it. At runtime your browser asks for origin consent and never forwards your API keys or sly_data."
                    example="peer:weather → weather.example/agent-manifest.json"
                  />
                </div>
                {draft.peers.length > 0 && (
                  <div className="space-y-1.5">
                    {draft.peers.map((p) => (
                      <div
                        key={p.alias}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0e1013] px-3 py-2 font-mono text-[12px]"
                      >
                        <span className="text-[#f1f3f5]">
                          peer:{p.alias} → {p.networkName}{" "}
                          <span className="text-[#8b93a1]">({p.manifestUrl})</span>
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const has = activeAgent.peerRefs.includes(p.alias);
                              updateAgent(activeAgent.name, {
                                peerRefs: has
                                  ? activeAgent.peerRefs.filter((r) => r !== p.alias)
                                  : [...activeAgent.peerRefs, p.alias],
                              });
                            }}
                            className="btn-secondary min-h-[28px] px-2 text-[12px]"
                          >
                            {activeAgent.peerRefs.includes(p.alias) ? "Attached" : "Attach"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                peers: prev.peers.filter((x) => x.alias !== p.alias),
                              }))
                            }
                            className="text-[#8b93a1] hover:text-[#e27d7d]"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    value={peerDraft.alias}
                    onChange={(e) =>
                      setPeerDraft((p) => ({ ...p, alias: e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") }))
                    }
                    placeholder="alias (e.g. weather)"
                    className="field-input font-mono text-[12px]"
                  />
                  <input
                    value={peerDraft.networkName}
                    onChange={(e) => setPeerDraft((p) => ({ ...p, networkName: e.target.value }))}
                    placeholder="network name"
                    className="field-input font-mono text-[12px]"
                  />
                  <input
                    value={peerDraft.manifestUrl}
                    onChange={(e) => setPeerDraft((p) => ({ ...p, manifestUrl: e.target.value }))}
                    placeholder="https://peer/.well-known/agent-manifest.json"
                    className="field-input font-mono text-[12px]"
                  />
                  <button type="button" onClick={addPeerLink} className="btn-secondary">
                    + Add peer link
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "hocon" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="panel flex flex-col overflow-hidden rounded-xl bg-[#0e1013]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
              <span className="font-mono text-[12px] font-medium text-[#f1f3f5]">
                Neuro SAN HOCON Authoring
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void compileRawHocon()}
                  disabled={compiling || !hoconText.trim()}
                  className="btn-primary min-h-[30px] px-2.5 text-[12px] disabled:opacity-50"
                >
                  {compiling ? "Compiling…" : "Compile & Validate"}
                </button>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(hoconText)}
                  className="btn-secondary min-h-[30px] px-2"
                  data-tooltip="Copy HOCON"
                  aria-label="Copy HOCON"
                  style={{ cursor: "copy" }}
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
              className="flex-1 resize-none bg-transparent p-4 font-mono text-[12px] leading-relaxed text-[#f1f3f5] focus:outline-none"
            />
          </div>

          <div className="panel flex flex-col overflow-hidden rounded-xl bg-[#0e1013]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
              <span className="font-mono text-[12px] font-medium text-[#f1f3f5]">
                Resolved Portable JSON (WWAW Artifact)
              </span>
              {validation?.checksumSha256 && (
                <span className="font-mono text-[12px] text-[#8b93a1]">
                  sha256:{validation.checksumSha256.slice(0, 12)}
                </span>
              )}
            </div>
            <pre className="max-h-[480px] overflow-auto p-4 font-mono text-[12px] leading-relaxed text-[#b4bac4]">
              {resolvedJson
                ? JSON.stringify(resolvedJson, null, 2)
                : "// Save or compile HOCON to inspect the resolved JSON network artifact."}
            </pre>
          </div>
        </div>
      )}

      {/* Validation Diagnostics */}
      {validation && (
        <div className="panel rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="font-medium">
              {validation.valid ? (
                <span className="text-[#5cd68d]">✓ Valid network definition</span>
              ) : (
                <span className="text-[#e8a3a3]">✕ Validation failed</span>
              )}
            </div>
            <div className="font-mono text-[12px] tabular-nums text-[#8b93a1]">
              front_man: {validation.frontAgent ?? "none"} · agents: {validation.agentCount} · edges:{" "}
              {validation.edgeCount} · max_depth: {validation.maxDetectedDepth}
            </div>
          </div>
          {validation.issues.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {validation.issues.map((issue, idx) => (
                <li
                  key={`${issue.code}-${idx}`}
                  className="rounded-lg px-3 py-2 font-mono text-[12px]"
                  style={
                    issue.severity === "error"
                      ? {
                          backgroundColor: "rgba(226, 125, 125, 0.08)",
                          boxShadow: "0 0 0 1px rgba(226, 125, 125, 0.25)",
                          color: "#e8a3a3",
                        }
                      : {
                          backgroundColor: "rgba(216, 167, 92, 0.08)",
                          boxShadow: "0 0 0 1px rgba(216, 167, 92, 0.25)",
                          color: "#e7c489",
                        }
                  }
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

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[12px] font-medium text-[#b4bac4]">{label}</span>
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
      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors ${
        active
          ? "border-[#f1f3f5] text-[#f1f3f5]"
          : "border-transparent text-[#8b93a1] hover:text-[#b4bac4]"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
