import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  GitBranch,
  LayoutGrid,
  ListOrdered,
  Plus,
  Save,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  api,
  ApiError,
  formatCredits,
  type ModelTier,
  type DiscoveredMcpTool,
  type NetworkAgentNode,
  type NetworkDraftDefinition,
  type NetworkMcpServerLink,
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
  mcpServers: [],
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

  const [studioMode, setStudioMode] = useState<"wizard" | "full">(initialNetwork ? "full" : "wizard");
  const [wizardStep, setWizardStep] = useState<number>(0);
  const [slugTouched, setSlugTouched] = useState<boolean>(Boolean(initialNetwork));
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
  const [mcpDraft, setMcpDraft] = useState<NetworkMcpServerLink>({
    alias: "",
    url: "http://localhost:6101/mcp",
    description: "",
    allowedTools: [],
    allowWrites: false,
  });
  const [discoveredPreviewTools, setDiscoveredPreviewTools] = useState<DiscoveredMcpTool[]>([]);
  const [discoveringMcp, setDiscoveringMcp] = useState(false);
  const [mcpDiscoverError, setMcpDiscoverError] = useState<string | null>(null);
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

  async function runPreviewDiscoverMcp() {
    if (!mcpDraft.url.trim()) return;
    setDiscoveringMcp(true);
    setMcpDiscoverError(null);
    try {
      const res = await api.previewDiscoverMcpTools(mcpDraft.url.trim());
      setDiscoveredPreviewTools(res.tools);
      // Pre-select all read-only tools automatically (safe default!)
      setMcpDraft((prev) => ({
        ...prev,
        allowedTools: res.tools
          .filter((t) => prev.allowWrites || !t.isWriteOperation)
          .map((t) => t.name),
      }));
    } catch (err) {
      setDiscoveredPreviewTools([]);
      setMcpDiscoverError(
        err instanceof ApiError ? err.message : "Could not reach MCP server. Confirm it is running and supports tools/list.",
      );
    } finally {
      setDiscoveringMcp(false);
    }
  }

  function addMcpServerLink() {
    const cleanAlias = mcpDraft.alias.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const cleanUrl = mcpDraft.url.trim();
    if (!cleanAlias || !cleanUrl) return;
    const currentServers = draft.mcpServers ?? [];
    if (currentServers.some((s) => s.alias === cleanAlias)) {
      setMessage({ tone: "error", text: `MCP alias "${cleanAlias}" already exists.` });
      return;
    }
    const nextServer: NetworkMcpServerLink = {
      ...mcpDraft,
      alias: cleanAlias,
      url: cleanUrl,
      description: mcpDraft.description.trim(),
    };
    setDraft((prev) => ({
      ...prev,
      mcpServers: [...(prev.mcpServers ?? []), nextServer],
      agents: prev.agents.map((a) =>
        a.name === selectedAgent && !a.mcpToolRefs.includes(cleanAlias)
          ? { ...a, mcpToolRefs: [...a.mcpToolRefs, cleanAlias] }
          : a,
      ),
    }));
    setMcpDraft({ alias: "", url: "http://localhost:6101/mcp", description: "", allowedTools: [], allowWrites: false });
    setDiscoveredPreviewTools([]);
    setMcpDiscoverError(null);
    setMessage({ tone: "ok", text: `Linked MCP server mcp:${cleanAlias} and attached it to "${selectedAgent}".` });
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

  const WIZARD_STEPS = [
    { key: "basics", label: "Basics & Visibility", short: "Basics" },
    { key: "pricing", label: "Pricing & Execution", short: "Pricing" },
    { key: "agents", label: "Agents & Instructions", short: "Agents" },
    { key: "schema", label: "Inputs, Tools & Peers", short: "Tools & Peers" },
    { key: "review", label: "Review & Save", short: "Review" },
  ] as const;

  const canAdvanceFromBasics = title.trim().length >= 2 && slug.trim().length >= 2;
  const basicsHint =
    !canAdvanceFromBasics
      ? "Enter a Title (2+ chars) and Slug (2+ lowercase letters, numbers, or hyphens) to continue."
      : null;

  const pricingSection = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12px] font-medium text-[#b4bac4]">
          Pricing &amp; Execution Mode
        </div>
        <span className="font-mono text-xs text-[#8b93a1]">
          1 MESH = 1,000,000 microcredits
        </span>
      </div>

      {visibility === "private" ? (
        <div
          className="rounded-xl bg-[#1a1e25] p-4"
          style={{ boxShadow: "0 0 0 1.5px rgba(141,179,209,0.45)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-semibold text-[#f1f3f5]">
              Private Hosted (Compute Only)
            </span>
            <span className="rounded bg-[#8db3d1]/15 px-2 py-0.5 font-mono text-[10.5px] text-[#a9c8e0]">
              Hosted · Private ACL
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[#8b93a1]">
            Hosted exclusively for you and invited ACL users — not listed in Marketplace and returns 404 to everyone else. There is no creator fee or public download; you pay only AgentMesh compute/routing costs.
          </p>
          <ul className="mt-2.5 space-y-1 text-[11.5px] text-[#b4bac4]">
            <li>• Platform models (`primary` / `premium`): live token + infra cost with margin</li>
            <li>• Hosted BYOK (your key): small server routing fee only (~0.0002 MESH min)</li>
            <li>• Can still connect to `public` WWAW peers or paid `discoverable` agents (via API key / wallet)</li>
          </ul>
        </div>
      ) : visibility === "public" ? (
        <div
          className="rounded-xl bg-[#1a1e25] p-4"
          style={{ boxShadow: "0 0 0 1.5px rgba(92,214,141,0.5)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-semibold text-[#f1f3f5]">
              Free &amp; Open (Browser Local)
            </span>
            <span className="rounded bg-[#5cd68d]/15 px-2 py-0.5 font-mono text-[10.5px] text-[#8be0ad]">
              Open WWAW JSON
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[#8b93a1]">
            We host the public WWAW manifest and network JSON only — no LLM is provided by AgentMesh. Anyone can run it directly in their browser with their own API key (0 MESH) or self-host it.
          </p>
          <p className="mt-2 text-[11.5px] text-[#e6be7d]">
            Want to charge users or keep prompts private? Switch Visibility to <strong>discoverable</strong>.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {(
            [
              {
                id: "free_local" as const,
                title: "Free & Open",
                badge: "Marketplace · Free",
                summary:
                  "Listed in Marketplace for 0 MESH developer fee. Callers run with their own API key (Browser or Hosted BYOK) or pay compute only on platform models.",
                details: [
                  "Zero creator fee charged to callers",
                  "Great for demos, open source & adoption",
                  "Can link to other public or paid peers",
                ],
              },
              {
                id: "per_execution" as const,
                title: "Pay Per Run",
                badge: "Hosted · IP Protected",
                summary:
                  "Runs on AgentMesh servers so raw prompts stay private (403 to direct downloads). You earn on every non-owner call.",
                details: [
                  "Creator paid EVEN on Hosted BYOK",
                  "80% net to you · 20% platform commission",
                  "Consumers also pay live compute/routing",
                ],
              },
              {
                id: "subscription" as const,
                title: "Monthly Subscription",
                badge: "Hosted · Recurring",
                summary:
                  "Requires an active subscription (402 otherwise) unless you add a pay-per-run fallback plan under My Agents.",
                details: [
                  "Raw prompts stay protected (403)",
                  "Subscribers pay upfront (80% net to you)",
                  "Each run deducts compute/routing only",
                ],
              },
            ] as const
          ).map((opt) => {
            const selected = pricingMode === opt.id;
            const priceLocked = Boolean(initialNetwork?.latestPublishedVersion);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={priceLocked}
                onClick={() => {
                  if (!priceLocked) setPricingMode(opt.id);
                }}
                aria-pressed={selected}
                className={`flex flex-col items-start rounded-xl p-4 text-left transition-colors ${
                  priceLocked ? "cursor-not-allowed opacity-70 " : ""
                }${
                  selected
                    ? "bg-[#1a1e25] text-[#f1f3f5]"
                    : "bg-[#0e1013] text-[#b4bac4] hover:bg-[#14171c]"
                }`}
                style={{
                  boxShadow: selected
                    ? "0 0 0 1.5px rgba(92,214,141,0.55)"
                    : "0 0 0 1px rgba(255,255,255,0.08)",
                }}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[#f1f3f5]">{opt.title}</span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10.5px] ${
                      selected
                        ? "bg-[#5cd68d]/15 text-[#8be0ad]"
                        : "bg-white/[0.06] text-[#8b93a1]"
                    }`}
                  >
                    {opt.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#8b93a1]">
                  {opt.summary}
                </p>
                <ul className="mt-2.5 space-y-1 text-[11.5px] text-[#b4bac4]">
                  {opt.details.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      )}

      {visibility === "discoverable" && pricingMode !== "free_local" && (
        <div
          className="grid gap-3 rounded-xl bg-[#0e1013] p-4 sm:grid-cols-2 lg:items-center"
          style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
        >
          {initialNetwork?.latestPublishedVersion && (
            <div className="rounded-lg bg-[#d8a75c]/12 px-3 py-2 text-[12px] text-[#e6be7d] sm:col-span-2">
              Pricing is locked on published <strong>v{initialNetwork.latestPublishedVersion}</strong>. To change price or pricing mode, publish a new semver version from <strong>My Agents → Publish</strong>.
            </div>
          )}
          <Field
            label={
              pricingMode === "subscription"
                ? `Base fallback price (microcredits · ${formatCredits(priceMicrocredits)} MESH)`
                : `Price per run (microcredits · ${formatCredits(priceMicrocredits)} MESH)`
            }
          >
            <div className="space-y-1">
              <input
                type="number"
                min={0}
                disabled={Boolean(initialNetwork?.latestPublishedVersion)}
                value={priceMicrocredits}
                onChange={(e) => setPriceMicrocredits(Math.max(0, Number(e.target.value)))}
                className="field-input font-mono tabular-nums disabled:opacity-50"
              />
              <p className="text-xs text-[#8b93a1]">
                Tip: 10,000 = 0.01 MESH · 1,000,000 = 1 MESH. Fine-tune usage rates under My Agents → Pricing Plans.
              </p>
            </div>
          </Field>
          <div className="space-y-1 rounded-lg bg-[#121418] p-3 text-[12px] text-[#b4bac4]">
            {(() => {
              const gross = Math.max(0, Math.trunc(priceMicrocredits));
              const rawComm = gross > 0 ? Math.ceil((gross * 2000) / 10_000) : 0;
              const comm = gross >= 2 ? Math.min(gross - 1, rawComm) : Math.min(gross, rawComm);
              const net = gross - comm;
              return (
                <>
                  <div className="flex justify-between font-mono text-[11.5px]">
                    <span className="text-[#8b93a1]">Your net (80%):</span>
                    <span className="text-[#5cd68d]">{formatCredits(net)} MESH</span>
                  </div>
                  <div className="flex justify-between font-mono text-[11.5px]">
                    <span className="text-[#8b93a1]">Platform commission (20%):</span>
                    <span>{formatCredits(comm)} MESH</span>
                  </div>
                  <div className="border-t border-white/[0.06] pt-1 text-xs text-[#8b93a1]">
                    {pricingMode === "subscription"
                      ? "Non-subscribers get 402 SUBSCRIPTION_REQUIRED unless you add a per-run plan."
                      : "On Hosted BYOK, consumers still pay your full fee + ~0.0002 MESH routing."}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );

  const mcpServersSection = activeAgent ? (
    <div className="space-y-3 border-t border-white/[0.06] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#b4bac4]">
          <span>
            Live MCP servers (<code className="font-mono">mcp:&lt;alias&gt;</code>)
          </span>
          <HelpCard
            title="Link Live MCP Servers"
            badge="MCP"
            body="Attach any HTTP JSON-RPC /mcp server. AgentMesh automatically discovers usable tools directly from its tools/list response — no manual comma-separated tool names needed. Write tools stay blocked unless explicitly enabled."
            example="mcp:tablepass → http://localhost:6101/mcp"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setMcpDraft({
              alias: "tablepass",
              url: "http://localhost:6101/mcp",
              description: "Live TablePass Bengaluru restaurant registry, menus, availability, and reviews.",
              allowedTools: [],
              allowWrites: false,
            });
            setMcpDiscoverError(null);
          }}
          className="rounded-md bg-[#171a20] px-2.5 py-1 font-mono text-xs text-[#8db3d1] hover:bg-[#1d2128]"
        >
          Load TablePass (:6101/mcp)
        </button>
      </div>

      {(draft.mcpServers ?? []).length > 0 && (
        <div className="space-y-2">
          {(draft.mcpServers ?? []).map((srv) => {
            const attached = activeAgent.mcpToolRefs.includes(srv.alias);
            return (
              <div
                key={srv.alias}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-[#0e1013] px-3 py-2.5 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span className="text-[#f1f3f5]">mcp:{srv.alias}</span>
                    <span className="truncate text-[#8b93a1]">{srv.url}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs ${
                        srv.allowWrites
                          ? "bg-[#d8a75c]/15 text-[#d8a75c]"
                          : "bg-[#5cd68d]/12 text-[#5cd68d]"
                      }`}
                    >
                      {srv.allowWrites ? "Writes enabled" : "Read-only"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {srv.allowedTools.length > 0 ? (
                      srv.allowedTools.map((toolName) => (
                        <span
                          key={toolName}
                          className="rounded bg-[#171a20] px-2 py-0.5 font-mono text-xs text-[#b4bac4]"
                        >
                          {toolName}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#8b93a1]">Auto-exposes all read-only tools from /mcp</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateAgent(activeAgent.name, {
                        mcpToolRefs: attached
                          ? activeAgent.mcpToolRefs.filter((r) => r !== srv.alias)
                          : [...activeAgent.mcpToolRefs, srv.alias],
                      })
                    }
                    className="btn-secondary min-h-[28px] px-2.5 text-xs"
                  >
                    {attached ? "Attached" : "Attach"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        mcpServers: (prev.mcpServers ?? []).filter((x) => x.alias !== srv.alias),
                        agents: prev.agents.map((a) => ({
                          ...a,
                          mcpToolRefs: a.mcpToolRefs.filter((r) => r !== srv.alias),
                        })),
                      }))
                    }
                    className="text-xs text-[#8b93a1] hover:text-[#e27d7d]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-2.5 rounded-lg bg-[#0e1013] p-3" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
        <div className="grid gap-2 sm:grid-cols-3">
          <input
            value={mcpDraft.alias}
            onChange={(e) =>
              setMcpDraft((p) => ({ ...p, alias: e.target.value.replace(/[^a-zA-Z0-9_-]/g, "") }))
            }
            placeholder="alias (e.g. tablepass)"
            className="field-input font-mono text-xs"
          />
          <input
            value={mcpDraft.url}
            onChange={(e) => setMcpDraft((p) => ({ ...p, url: e.target.value }))}
            placeholder="http://localhost:6101/mcp"
            className="field-input font-mono text-xs sm:col-span-2"
          />
        </div>
        <input
          value={mcpDraft.description}
          onChange={(e) => setMcpDraft((p) => ({ ...p, description: e.target.value }))}
          placeholder="Optional description (e.g. Live restaurant list, menus, and open tables)"
          className="field-input text-xs"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#b4bac4]">
            <input
              type="checkbox"
              checked={mcpDraft.allowWrites}
              onChange={(e) => setMcpDraft((p) => ({ ...p, allowWrites: e.target.checked }))}
              className="h-4 w-4 accent-[#d8a75c]"
            />
            Allow write tools (keep off for safe read-only discovery)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={discoveringMcp || !mcpDraft.url.trim()}
              onClick={() => void runPreviewDiscoverMcp()}
              className="btn-secondary min-h-[32px] px-3 text-xs"
            >
              {discoveringMcp ? "Discovering…" : "Discover tools"}
            </button>
            <button
              type="button"
              disabled={!mcpDraft.alias.trim() || !mcpDraft.url.trim()}
              onClick={addMcpServerLink}
              className="btn-primary min-h-[32px] px-3 text-xs disabled:opacity-50"
            >
              + Add MCP server
            </button>
          </div>
        </div>

        {mcpDiscoverError && (
          <p className="rounded-md bg-[#e27d7d]/12 px-2.5 py-2 text-xs text-[#e27d7d]">
            {mcpDiscoverError}
          </p>
        )}

        {discoveredPreviewTools.length > 0 && (
          <div className="space-y-1.5 border-t border-white/[0.06] pt-2.5">
            <div className="text-xs font-medium text-[#b4bac4]">
              Discovered {discoveredPreviewTools.length} tool(s) from <code className="font-mono">/mcp</code> — uncheck any to exclude:
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {discoveredPreviewTools.map((tool) => {
                const checked = mcpDraft.allowedTools.includes(tool.name);
                const blockedWrite = Boolean(tool.isWriteOperation && !mcpDraft.allowWrites);
                return (
                  <label
                    key={tool.name}
                    className={`flex cursor-pointer items-start gap-2 rounded-md bg-[#121418] px-2.5 py-2 text-xs ${
                      blockedWrite ? "opacity-60" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={blockedWrite}
                      onChange={() =>
                        setMcpDraft((prev) => ({
                          ...prev,
                          allowedTools: checked
                            ? prev.allowedTools.filter((n) => n !== tool.name)
                            : [...prev.allowedTools, tool.name],
                        }))
                      }
                      className="mt-0.5 h-3.5 w-3.5 accent-[#5cd68d]"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[#f1f3f5]">
                        <span>{tool.name}</span>
                        {tool.isWriteOperation && (
                          <span className="rounded bg-[#d8a75c]/15 px-1.5 py-0.5 text-xs text-[#d8a75c]">
                            Write op
                          </span>
                        )}
                      </div>
                      {tool.description && (
                        <div className="mt-0.5 text-xs text-[#8b93a1]">{tool.description}</div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  ) : null;

  const schemaAndPeersSection = activeAgent ? (
    <div className="space-y-4">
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
      {availableMcpTools.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[12px] font-medium text-[#b4bac4]">Quick-attach from Integrations</span>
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

      {/* Live MCP Servers (links.json mcp_servers) Visual Editor */}
      {mcpServersSection}
    </div>
  ) : null;

  return (
    <div className="animate-view-in space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Agent Studio</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            {studioMode === "wizard"
              ? "Guided 5-step flow to configure, validate, and save your agent network."
              : "Author Neuro SAN-compatible HOCON agent networks via structured forms, visual graph, or raw HOCON."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg bg-[#0e1013] p-0.5"
            style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.08)" }}
            role="group"
            aria-label="Studio editing mode"
          >
            <button
              type="button"
              onClick={() => setStudioMode("wizard")}
              aria-pressed={studioMode === "wizard"}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                studioMode === "wizard"
                  ? "bg-[#1d2128] text-[#f1f3f5]"
                  : "text-[#8b93a1] hover:text-[#f1f3f5]"
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" /> Step-by-step
            </button>
            <button
              type="button"
              onClick={() => setStudioMode("full")}
              aria-pressed={studioMode === "full"}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                studioMode === "full"
                  ? "bg-[#1d2128] text-[#f1f3f5]"
                  : "text-[#8b93a1] hover:text-[#f1f3f5]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Full Studio
            </button>
          </div>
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

      {/* Step-by-step Guided Wizard */}
      {studioMode === "wizard" && (
        <section className="space-y-4">
          {/* Stepper Bar */}
          <nav
            aria-label="Agent creation steps"
            className="panel flex flex-wrap items-center gap-2 rounded-xl px-4 py-3"
          >
            {WIZARD_STEPS.map((st, idx) => {
              const isActive = wizardStep === idx;
              const isDone = wizardStep > idx;
              const locked = idx > 0 && !canAdvanceFromBasics;
              return (
                <button
                  key={st.key}
                  type="button"
                  disabled={locked}
                  onClick={() => setWizardStep(idx)}
                  aria-current={isActive ? "step" : undefined}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                    locked ? "cursor-not-allowed opacity-45 " : ""
                  }${
                    isActive
                      ? "bg-[#f1f3f5] text-[#0b0c0e]"
                      : isDone
                        ? "bg-[#5cd68d]/12 text-[#8be0ad] hover:bg-[#5cd68d]/18"
                        : "bg-[#0e1013] text-[#8b93a1] hover:text-[#f1f3f5]"
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-xs font-semibold ${
                      isActive
                        ? "bg-[#0b0c0e]/15 text-[#0b0c0e]"
                        : isDone
                          ? "bg-[#5cd68d]/25 text-[#5cd68d]"
                          : "bg-white/[0.08] text-[#b4bac4]"
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3" /> : idx + 1}
                  </span>
                  <span className="hidden sm:inline">{st.label}</span>
                  <span className="sm:hidden">{st.short}</span>
                </button>
              );
            })}
          </nav>

          {/* Wizard Card */}
          <div className="panel space-y-5 rounded-xl p-6">
            {wizardStep === 0 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="font-mono text-xs uppercase tracking-wider text-[#8b93a1]">
                    Step 1 of 5
                  </div>
                  <h2 className="text-[19px] font-semibold text-[#f1f3f5]">Basics &amp; Visibility</h2>
                  <p className="text-[13px] text-[#8b93a1]">
                    Name your agent network and decide who can discover, download, or run it.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Title">
                    <input
                      value={title}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        setTitle(nextTitle);
                        if (!editingId && !slugTouched) {
                          setSlug(
                            nextTitle
                              .toLowerCase()
                              .trim()
                              .replace(/[^a-z0-9]+/g, "-")
                              .replace(/^-+|-+$/g, "")
                              .slice(0, 60),
                          );
                        }
                      }}
                      placeholder="e.g. Support Triage Mesh"
                      className="field-input"
                    />
                  </Field>
                  <Field label="Slug (URL & manifest ID)">
                    <input
                      value={slug}
                      disabled={Boolean(editingId)}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                      }}
                      placeholder="support-triage-mesh"
                      className="field-input font-mono disabled:opacity-50"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Description">
                      <input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Short summary of what this agent network does"
                        className="field-input"
                      />
                    </Field>
                  </div>
                  <Field label="Category">
                    <input
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="research, support, coding, analytics"
                      className="field-input"
                    />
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
                </div>

                <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
                  <div className="text-[12px] font-medium text-[#b4bac4]">Who can find &amp; use this agent?</div>
                  <div className="grid gap-3 md:grid-cols-3">
                    {(
                      [
                        {
                          id: "public" as const,
                          title: "Public",
                          badge: "Free & Open",
                          desc: "Open WWAW manifest and downloadable JSON. Anyone can run locally or self-host (cannot be paid).",
                        },
                        {
                          id: "discoverable" as const,
                          title: "Discoverable",
                          badge: "Marketplace",
                          desc: "Listed in Marketplace. Choose Free, Pay Per Run, or Monthly Subscription with IP protection.",
                        },
                        {
                          id: "private" as const,
                          title: "Private",
                          badge: "ACL Only",
                          desc: "Hosted only for you & invited users. Hidden from Marketplace and returns 404 to everyone else.",
                        },
                      ] as const
                    ).map((opt) => {
                      const selected = visibility === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setVisibility(opt.id);
                            if (opt.id !== "discoverable" && pricingMode !== "free_local") {
                              setPricingMode("free_local");
                              setPriceMicrocredits(0);
                            }
                          }}
                          className={`rounded-xl p-4 text-left transition-colors ${
                            selected
                              ? "bg-[#1a1e25] text-[#f1f3f5]"
                              : "bg-[#0e1013] text-[#b4bac4] hover:bg-[#14171c]"
                          }`}
                          style={{
                            boxShadow: selected
                              ? "0 0 0 1.5px rgba(92,214,141,0.55)"
                              : "0 0 0 1px rgba(255,255,255,0.08)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13.5px] font-semibold text-[#f1f3f5]">{opt.title}</span>
                            <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10.5px] text-[#8b93a1]">
                              {opt.badge}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[12px] leading-relaxed text-[#8b93a1]">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {basicsHint && (
                  <p className="text-[12px] text-[#e7c489]">{basicsHint}</p>
                )}
              </div>
            )}

            {wizardStep === 1 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="font-mono text-xs uppercase tracking-wider text-[#8b93a1]">
                    Step 2 of 5
                  </div>
                  <h2 className="text-[19px] font-semibold text-[#f1f3f5]">Pricing &amp; Execution</h2>
                  <p className="text-[13px] text-[#8b93a1]">
                    Configure how this <strong className="text-[#f1f3f5]">{visibility}</strong> agent is billed and executed.
                  </p>
                </div>
                {pricingSection}
              </div>
            )}

            {wizardStep === 2 && activeAgent && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-mono text-xs uppercase tracking-wider text-[#8b93a1]">
                      Step 3 of 5
                    </div>
                    <h2 className="text-[19px] font-semibold text-[#f1f3f5]">Agents &amp; Instructions</h2>
                    <p className="text-[13px] text-[#8b93a1]">
                      Define your front coordinator and any specialist sub-agents it can delegate to.
                    </p>
                  </div>
                  <button type="button" onClick={addAgent} className="btn-secondary">
                    <Plus className="h-3.5 w-3.5" /> Add agent
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {draft.agents.map((a) => {
                    const isFront = a.name === draft.frontAgent;
                    const isSelected = a.name === activeAgent.name;
                    return (
                      <button
                        key={a.name}
                        type="button"
                        onClick={() => setSelectedAgent(a.name)}
                        className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-[12px] transition-colors ${
                          isSelected
                            ? "bg-[#1d2128] text-[#f1f3f5]"
                            : "bg-[#0e1013] text-[#8b93a1] hover:text-[#f1f3f5]"
                        }`}
                        style={{
                          boxShadow: isSelected
                            ? "0 0 0 1px rgba(241,243,245,0.45)"
                            : "0 0 0 1px rgba(255,255,255,0.08)",
                        }}
                      >
                        <span>{a.name}</span>
                        {isFront && (
                          <span className="rounded bg-[#f1f3f5]/12 px-1.5 py-0.5 text-xs font-semibold text-[#f1f3f5]">
                            FRONT
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div
                  className="space-y-4 rounded-xl bg-[#0e1013] p-4"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                    <span className="font-mono text-[13.5px] font-semibold text-[#f1f3f5]">
                      Editing: {activeAgent.name}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {draft.frontAgent !== activeAgent.name && (
                        <button
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, frontAgent: activeAgent.name }))}
                          className="btn-secondary min-h-[28px] px-2.5 text-[12px]"
                        >
                          Set as front_man
                        </button>
                      )}
                      {draft.agents.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeAgent(activeAgent.name)}
                          className="btn-secondary min-h-[28px] px-2.5 text-[12px] text-[#e8a3a3]"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field label="Agent ID">
                      <div className="flex gap-2">
                        <input
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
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
                    <Field label="Abstract Model Preference">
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
                      <Field label="Role Description">
                        <input
                          value={activeAgent.description}
                          onChange={(e) => updateAgent(activeAgent.name, { description: e.target.value })}
                          className="field-input"
                        />
                      </Field>
                    </div>
                  </div>

                  <Field label="System Instructions">
                    <textarea
                      rows={4}
                      value={activeAgent.instructions}
                      onChange={(e) => updateAgent(activeAgent.name, { instructions: e.target.value })}
                      className="field-input font-mono text-[12px] leading-relaxed"
                    />
                  </Field>

                  <Field label="Activation Command">
                    <input
                      value={activeAgent.command}
                      onChange={(e) => updateAgent(activeAgent.name, { command: e.target.value })}
                      className="field-input"
                    />
                  </Field>

                  {draft.agents.length > 1 && (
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
                  )}
                </div>

                {savedAgents.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[#b4bac4]">Import from Agent Library</span>
                    <div className="flex flex-wrap gap-2">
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
              </div>
            )}

            {wizardStep === 3 && activeAgent && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-mono text-xs uppercase tracking-wider text-[#8b93a1]">
                      Step 4 of 5
                    </div>
                    <h2 className="text-[19px] font-semibold text-[#f1f3f5]">Inputs, Tools &amp; Peers</h2>
                    <p className="text-[13px] text-[#8b93a1]">
                      Configure structured inputs, MCP tools, <code className="font-mono">sly_data</code> privacy, and external WWAW peer links for <span className="font-mono text-[#f1f3f5]">{activeAgent.name}</span>.
                    </p>
                  </div>
                  {draft.agents.length > 1 && (
                    <select
                      aria-label="Choose agent to configure"
                      value={activeAgent.name}
                      onChange={(e) => setSelectedAgent(e.target.value)}
                      className="field-input w-auto font-mono text-[12px]"
                    >
                      {draft.agents.map((a) => (
                        <option key={a.name} value={a.name}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {schemaAndPeersSection}
              </div>
            )}

            {wizardStep === 4 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="font-mono text-xs uppercase tracking-wider text-[#8b93a1]">
                    Step 5 of 5
                  </div>
                  <h2 className="text-[19px] font-semibold text-[#f1f3f5]">Review, Validate &amp; Save</h2>
                  <p className="text-[13px] text-[#8b93a1]">
                    Confirm your setup, compile Neuro SAN HOCON + JSON, and save your draft. You can publish from <strong>My Agents</strong> once valid.
                  </p>
                </div>

                <div
                  className="grid gap-3 rounded-xl bg-[#0e1013] p-4 sm:grid-cols-2 lg:grid-cols-3"
                  style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                >
                  <div>
                    <div className="text-xs text-[#8b93a1]">Network</div>
                    <div className="mt-0.5 text-[14px] font-semibold text-[#f1f3f5]">{title || "Untitled"}</div>
                    <div className="font-mono text-[12px] text-[#8b93a1]">{slug || "—"}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#8b93a1]">Visibility &amp; Pricing</div>
                    <div className="mt-0.5 font-mono text-[13px] text-[#f1f3f5]">
                      {visibility} · {pricingMode}
                    </div>
                    <div className="font-mono text-[12px] text-[#5cd68d]">
                      {pricingMode === "free_local" ? "0 MESH developer fee" : `${formatCredits(priceMicrocredits)} MESH`}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#8b93a1]">Topology</div>
                    <div className="mt-0.5 text-[13px] text-[#f1f3f5]">
                      {draft.agents.length} agent{draft.agents.length === 1 ? "" : "s"} · front:{" "}
                      <span className="font-mono">{draft.frontAgent}</span>
                    </div>
                    <div className="font-mono text-[12px] text-[#8b93a1]">
                      peers: {draft.peers.length} · max depth: {draft.maxDelegationDepth}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void saveAndCompile()}
                    disabled={saving || !canAdvanceFromBasics}
                    className="btn-primary disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Compiling…" : editingId ? "Save & Validate" : "Create Draft"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioMode("full")}
                    className="btn-secondary"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Open in Full Studio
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
                </div>
              </div>
            )}

            {/* Wizard Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                disabled={wizardStep === 0}
                onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
                className="btn-secondary disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
              <div className="font-mono text-[11.5px] text-[#8b93a1]">
                Step {wizardStep + 1} / {WIZARD_STEPS.length}
              </div>
              {wizardStep < WIZARD_STEPS.length - 1 ? (
                <button
                  type="button"
                  disabled={wizardStep === 0 && !canAdvanceFromBasics}
                  onClick={() => setWizardStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))}
                  className="btn-primary disabled:opacity-40"
                >
                  Next step <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void saveAndCompile()}
                  disabled={saving || !canAdvanceFromBasics}
                  className="btn-primary disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Compiling…" : editingId ? "Save & Validate" : "Create Draft"}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {studioMode === "full" && (
        <>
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
        <Field label="Visibility (Who can find & inspect)">
          <select
            value={visibility}
            onChange={(e) => {
              const next = e.target.value as Visibility;
              setVisibility(next);
              if (next !== "discoverable" && pricingMode !== "free_local") {
                setPricingMode("free_local");
                setPriceMicrocredits(0);
              }
            }}
            className="field-input"
          >
            <option value="public">public — Free &amp; open WWAW JSON (cannot be paid)</option>
            <option value="discoverable">discoverable — Marketplace (Free or Paid)</option>
            <option value="private">private — Hosted for you &amp; invited users (cannot be paid)</option>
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

        {/* Clear Pricing Mode Section tailored to chosen Visibility */}
        <div className="border-t border-white/[0.06] pt-4 sm:col-span-2 lg:col-span-4">
          {pricingSection}
        </div>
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
                    <span className="rounded bg-[#f1f3f5]/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#f1f3f5]">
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
                <div className="flex items-end rounded-lg bg-[#0e1013] px-3 py-2 text-xs text-[#8b93a1]">
                  <span>
                    MCP tools are discovered directly from your <code className="font-mono text-[#b4bac4]">/mcp</code> endpoints below — no comma-separated tool refs needed.
                  </span>
                </div>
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

              {/* Live MCP Servers (links.json mcp_servers) Visual Editor */}
              {mcpServersSection}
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

        </>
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
