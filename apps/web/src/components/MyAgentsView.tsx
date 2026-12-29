import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  Boxes,
  CheckCircle2,
  Coins,
  Copy,
  Edit3,
  Globe,
  History,
  Lock,
  Plus,
  Rocket,
  Trash2,
  AlertTriangle,
  Archive,
  X,
} from "lucide-react";
import { api, ApiError, formatCredits, type StoredAgent, type StoredNetwork } from "../api";
import { ConfirmDialog } from "./ConfirmDialog";
import { ContextMenu, type ContextMenuState } from "./ContextMenu";
import { HelpCard } from "./HelpCard";

export function MyAgentsView({
  onCreateNew,
  onEdit,
  onTestInPlayground,
  onToast,
}: {
  onCreateNew: () => void;
  onEdit: (network: StoredNetwork) => void;
  onTestInPlayground: (slug: string) => void;
  onToast?: (tone: "ok" | "error", msg: string) => void;
}) {
  const [tab, setTab] = useState<"networks" | "library">("networks");
  const [networks, setNetworks] = useState<StoredNetwork[]>([]);
  const [agents, setAgents] = useState<StoredAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [publishTarget, setPublishTarget] = useState<StoredNetwork | null>(null);
  const [versionInput, setVersionInput] = useState("1.0.0");
  const [docsInput, setDocsInput] = useState("");
  const [publishPricingMode, setPublishPricingMode] = useState<StoredNetwork["pricingMode"]>("free_local");
  const [publishPriceMicro, setPublishPriceMicro] = useState(0);
  const [publishing, setPublishing] = useState(false);

  // Version History / Diff Drawer
  const [versionsTarget, setVersionsTarget] = useState<StoredNetwork | null>(null);
  const [versions, setVersions] = useState<Awaited<ReturnType<typeof api.listVersions>>["versions"]>([]);
  const [selectedVer, setSelectedVer] = useState<Awaited<ReturnType<typeof api.versionDetail>> | null>(null);
  const [versionTab, setVersionTab] = useState<"hocon" | "json" | "links">("hocon");

  // ACL Manager
  const [aclTarget, setAclTarget] = useState<StoredNetwork | null>(null);
  const [acls, setAcls] = useState<Awaited<ReturnType<typeof api.listNetworkPermissions>>["permissions"]>([]);
  const [aclEmail, setAclEmail] = useState("");
  const [aclPerm, setAclPerm] = useState<"read" | "execute" | "manage">("execute");

  // Pricing Plan Builder
  const [pricingTarget, setPricingTarget] = useState<StoredNetwork | null>(null);
  const [plans, setPlans] = useState<Awaited<ReturnType<typeof api.listPricingPlans>>["plans"]>([]);
  const [planName, setPlanName] = useState("Standard");
  const [planMode, setPlanMode] = useState<"free" | "per_invocation" | "usage_based" | "monthly_subscription">("per_invocation");
  const [planBaseMicro, setPlanBaseMicro] = useState(100_000);
  const [planInMicro, setPlanInMicro] = useState(0);
  const [planOutMicro, setPlanOutMicro] = useState(0);
  const [planToolMicro, setPlanToolMicro] = useState(0);
  const [planAllowance, setPlanAllowance] = useState("");
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StoredNetwork | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Reusable Agent Form
  const [agentName, setAgentName] = useState("");
  const [agentDisplay, setAgentDisplay] = useState("");
  const [agentDesc, setAgentDesc] = useState("");
  const [agentInst, setAgentInst] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [nRes, aRes] = await Promise.all([api.listNetworks(), api.listAgents()]);
      setNetworks(nRes.networks);
      setAgents(aRes.agents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load agents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function openVersions(net: StoredNetwork) {
    setVersionsTarget(net);
    setSelectedVer(null);
    const res = await api.listVersions(net.id);
    setVersions(res.versions);
    if (res.versions[0]) {
      setSelectedVer(await api.versionDetail(net.id, res.versions[0].version));
    }
  }

  async function openAcl(net: StoredNetwork) {
    setAclTarget(net);
    const res = await api.listNetworkPermissions(net.id);
    setAcls(res.permissions);
  }

  async function openPricing(net: StoredNetwork) {
    setPricingTarget(net);
    const res = await api.listPricingPlans(net.id, true);
    setPlans(res.plans);
    const active = res.plans.find((p) => p.isActive) ?? res.plans[0] ?? null;
    if (active) {
      setEditingPlanId(active.id);
      setPlanName(active.name);
      setPlanMode(active.billingMode as typeof planMode);
      setPlanBaseMicro(active.basePriceMicrocredits);
      setPlanInMicro(active.per1kInputMicrocredits);
      setPlanOutMicro(active.per1kOutputMicrocredits);
      setPlanToolMicro(active.toolCallMicrocredits);
      setPlanAllowance(active.monthlyAllowanceInvocations ? String(active.monthlyAllowanceInvocations) : "");
    } else {
      setEditingPlanId(null);
      setPlanName("Standard");
      setPlanMode(
        net.pricingMode === "subscription"
          ? "monthly_subscription"
          : net.pricingMode === "free_local"
            ? "free"
            : "per_invocation",
      );
      setPlanBaseMicro(net.priceMicrocredits || (net.pricingMode === "free_local" ? 0 : 100_000));
      setPlanInMicro(0);
      setPlanOutMicro(0);
      setPlanToolMicro(0);
      setPlanAllowance("");
    }
  }

  async function createPlan(e: FormEvent) {
    e.preventDefault();
    if (!pricingTarget || !planName.trim()) return;
    setSavingPlan(true);
    const payload = {
      name: planName.trim(),
      billingMode: planMode,
      basePriceMicrocredits: planMode === "free" ? 0 : Math.max(0, Math.trunc(planBaseMicro)),
      per1kInputMicrocredits: planMode === "usage_based" ? Math.max(0, Math.trunc(planInMicro)) : 0,
      per1kOutputMicrocredits: planMode === "usage_based" ? Math.max(0, Math.trunc(planOutMicro)) : 0,
      toolCallMicrocredits: planMode === "free" ? 0 : Math.max(0, Math.trunc(planToolMicro)),
      monthlyAllowanceInvocations:
        planMode === "monthly_subscription" && planAllowance.trim()
          ? Math.max(1, Math.trunc(Number(planAllowance)))
          : null,
    };
    try {
      const res = editingPlanId
        ? await api.updatePricingPlan(pricingTarget.id, editingPlanId, payload)
        : await api.createPricingPlan(pricingTarget.id, payload);
      const bumped = (res as { bumpedVersion?: string | null }).bumpedVersion;
      onToast?.(
        "ok",
        bumped
          ? `Pricing updated — auto-published v${bumped}.`
          : `Pricing plan "${payload.name}" saved.`,
      );
      setPlans((await api.listPricingPlans(pricingTarget.id, true)).plans);
      await load();
      setPricingTarget(null);
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Failed to save pricing plan.");
    } finally {
      setSavingPlan(false);
    }
  }

  async function grantAcl(e: FormEvent) {
    e.preventDefault();
    if (!aclTarget || !aclEmail.trim()) return;
    try {
      await api.grantNetworkPermission(aclTarget.id, { email: aclEmail.trim(), permission: aclPerm });
      setAclEmail("");
      setAcls((await api.listNetworkPermissions(aclTarget.id)).permissions);
      onToast?.("ok", "Permission granted.");
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Failed to grant permission.");
    }
  }

  async function createReusableAgent(e: FormEvent) {
    e.preventDefault();
    try {
      await api.createAgent({
        name: agentName.trim(),
        displayName: agentDisplay.trim(),
        description: agentDesc.trim(),
        instructions: agentInst.trim(),
        command: "",
        inputSchema: { type: "object", properties: {} },
        modelTier: "caller_default",
        timeoutSeconds: 60,
        maxInvocations: 10,
        privateContextPolicy: "deny_by_default",
        privateContextKeys: [],
        mcpToolRefs: [],
        subAgentRefs: [],
      });
      setAgentName("");
      setAgentDisplay("");
      setAgentDesc("");
      setAgentInst("");
      onToast?.("ok", "Reusable agent saved.");
      await load();
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Failed to save agent.");
    }
  }

  async function handlePublish() {
    if (!publishTarget) return;
    setPublishing(true);
    try {
      const res = await api.publishNetwork(publishTarget.id, {
        version: versionInput.trim(),
        documentationMd: docsInput.trim() || undefined,
        ...(publishTarget.visibility === "discoverable"
          ? {
              pricingMode: publishPricingMode,
              priceMicrocredits:
                publishPricingMode === "free_local" ? 0 : Math.max(0, Math.trunc(publishPriceMicro)),
            }
          : {}),
      });
      onToast?.(
        "ok",
        res.publicUrls
          ? `Published ${publishTarget.slug}@${res.version.version}.`
          : `Published private ${publishTarget.slug}@${res.version.version}.`,
      );
      setPublishTarget(null);
      setDocsInput("");
      await load();
    } catch (err) {
      onToast?.("error", err instanceof ApiError ? err.message : "Publish failed.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="animate-view-in space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">My Agents</h1>
          <p className="body-copy text-[14px] text-[#8b93a1]">
            Manage networks, immutable versions, private ACLs, and your reusable agent library.
          </p>
        </div>
        <button type="button" onClick={onCreateNew} className="btn-primary">
          <Plus className="h-4 w-4 -ml-0.5" /> New network
        </button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06]">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab("networks")}
            className={`border-b-2 px-3 py-2 text-[13px] font-medium ${
              tab === "networks" ? "border-[#f1f3f5] text-[#f1f3f5]" : "border-transparent text-[#8b93a1]"
            }`}
          >
            Networks ({networks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("library")}
            className={`border-b-2 px-3 py-2 text-[13px] font-medium ${
              tab === "library" ? "border-[#f1f3f5] text-[#f1f3f5]" : "border-transparent text-[#8b93a1]"
            }`}
          >
            Agent library ({agents.length})
          </button>
        </div>
        <div className="pb-1.5 pr-1">
          <HelpCard
            title="Networks vs. Agent Library"
            badge="Studio"
            label="Quick guide"
            body="A network is a publishable multi-agent graph (front_man + specialists + version + visibility). The agent library stores reusable single-agent templates you can import into any network. Right-click any network card for quick actions."
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl px-4 py-3 text-[13px] text-[#e8a3a3]" style={{ backgroundColor: "rgba(226,125,125,0.08)" }}>
          {error}
        </div>
      )}

      {tab === "library" ? (
        <div className="space-y-5">
          <form onSubmit={createReusableAgent} className="panel grid gap-3 rounded-xl p-5 sm:grid-cols-2">
            <input
              required
              value={agentName}
              onChange={(e) => setAgentName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ""))}
              placeholder="handle (e.g. fact_checker)"
              className="field-input font-mono"
            />
            <input
              required
              value={agentDisplay}
              onChange={(e) => setAgentDisplay(e.target.value)}
              placeholder="Display name"
              className="field-input"
            />
            <input
              value={agentDesc}
              onChange={(e) => setAgentDesc(e.target.value)}
              placeholder="Short description"
              className="field-input sm:col-span-2"
            />
            <textarea
              rows={2}
              value={agentInst}
              onChange={(e) => setAgentInst(e.target.value)}
              placeholder="System instructions…"
              className="field-input sm:col-span-2"
            />
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" className="btn-primary">
                Save reusable agent
              </button>
            </div>
          </form>

          <div className="panel divide-y divide-white/[0.06] overflow-hidden rounded-xl">
            {agents.length === 0 ? (
              <div className="px-5 py-6 text-[13px] text-[#8b93a1]">
                No reusable agents saved yet. Create one above to import into any network in Studio.
              </div>
            ) : (
              agents.map((a) => (
                <div key={a.id} className="row-hover flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="space-y-0.5">
                    <div className="font-mono text-[13px] font-medium text-[#f1f3f5]">{a.name}</div>
                    <div className="text-[12px] text-[#8b93a1]">{a.description || a.displayName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteAgent(a.id);
                      onToast?.("ok", `Deleted agent ${a.name}.`);
                      await load();
                    }}
                    className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      ) : !loading && networks.length === 0 ? (
        <div className="panel rounded-xl px-6 py-12 text-center">
          <Boxes className="mx-auto h-8 w-8 text-[#6d7584]" />
          <div className="mt-3 text-[15px] font-medium text-[#f1f3f5]">No agent networks yet</div>
          <p className="mt-1 text-[13px] text-[#8b93a1]">
            Open Agent Studio to compose your first Neuro SAN-compatible multi-agent network.
          </p>
          <button type="button" onClick={onCreateNew} className="btn-secondary mt-4">
            Create in Studio
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {networks.map((net) => {
            const valid = net.lastValidation?.valid ?? false;
            return (
              <div
                key={net.id}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const manifestUrl = `${window.location.origin}/.well-known/agent-manifest.json`;
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    items: [
                      {
                        id: "studio",
                        label: "Open in Studio",
                        icon: <Edit3 className="h-3.5 w-3.5" />,
                        action: () => onEdit(net),
                      },
                      ...(net.status === "published" && net.visibility !== "private"
                        ? [
                            {
                              id: "playground",
                              label: "Run in Playground",
                              icon: <Globe className="h-3.5 w-3.5" />,
                              action: () => onTestInPlayground(net.slug),
                            },
                          ]
                        : []),
                      {
                        id: "publish",
                        label: net.latestPublishedVersion ? "Publish new version" : "Publish network",
                        icon: <Rocket className="h-3.5 w-3.5" />,
                        disabled: !valid,
                        hint: valid ? undefined : "fix issues",
                        action: () => {
                          setPublishTarget(net);
                          setVersionInput(
                            net.latestPublishedVersion ? bumpPatch(net.latestPublishedVersion) : "1.0.0",
                          );
                        },
                      },
                      {
                        id: "pricing",
                        label: "Pricing Plans",
                        icon: <Coins className="h-3.5 w-3.5" />,
                        action: () => void openPricing(net),
                      },
                      ...(net.latestPublishedVersion
                        ? [
                            {
                              id: "versions",
                              label: "Version History",
                              icon: <History className="h-3.5 w-3.5" />,
                              action: () => void openVersions(net),
                            },
                          ]
                        : []),
                      {
                        id: "copy-manifest",
                        label: "Copy manifest URL",
                        icon: <Copy className="h-3.5 w-3.5" />,
                        action: () => {
                          void navigator.clipboard.writeText(manifestUrl).then(() => {
                            onToast?.("ok", "Copied manifest URL.");
                          });
                        },
                      },
                      ...(net.status === "published"
                        ? [
                            {
                              id: "unpublish",
                              label: "Unpublish",
                              icon: <Archive className="h-3.5 w-3.5" />,
                              action: () => {
                                void api.unpublishNetwork(net.id).then(async () => {
                                  onToast?.("ok", "Network unpublished.");
                                  await load();
                                });
                              },
                            },
                          ]
                        : []),
                      {
                        id: "delete",
                        label: "Delete network",
                        icon: <Trash2 className="h-3.5 w-3.5" />,
                        danger: true,
                        dividerBefore: true,
                        action: () => setDeleteTarget(net),
                      },
                    ],
                  });
                }}
                className="panel panel-interactive flex flex-col justify-between rounded-xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-semibold text-[#f1f3f5]">{net.title}</div>
                      <div className="mt-0.5 font-mono text-[12px] text-[#b4bac4]">{net.slug}</div>
                    </div>
                    <span className="rounded bg-[#171a20] px-2 py-0.5 font-mono text-[12px] text-[#8b93a1]">
                      {net.visibility}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[13px] text-[#8b93a1]">
                    {net.description || "No description."}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[12px] text-[#8b93a1]">
                    <span className={`inline-flex items-center gap-1 ${valid ? "text-[#5cd68d]" : "text-[#d8a75c]"}`}>
                      {valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                      {valid ? "valid" : "issues"}
                    </span>
                    <span>{net.status}</span>
                    {net.latestPublishedVersion && <span className="text-[#f1f3f5]">v{net.latestPublishedVersion}</span>}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => onEdit(net)} className="btn-secondary min-h-[32px] px-2.5 text-[12px]">
                      <Edit3 className="h-3 w-3" /> Studio
                    </button>
                    <button
                      type="button"
                      disabled={!valid}
                      onClick={() => {
                        setPublishTarget(net);
                        setVersionInput(net.latestPublishedVersion ? bumpPatch(net.latestPublishedVersion) : "1.0.0");
                        setPublishPricingMode(net.pricingMode);
                        setPublishPriceMicro(net.priceMicrocredits);
                      }}
                      className="btn-primary min-h-[32px] px-2.5 text-[12px] disabled:opacity-40"
                    >
                      <Rocket className="h-3 w-3" /> Publish
                    </button>
                    {net.latestPublishedVersion && (
                      <button type="button" onClick={() => void openVersions(net)} className="btn-secondary min-h-[32px] px-2.5 text-[12px]">
                        <History className="h-3 w-3" /> Versions
                      </button>
                    )}
                    {net.visibility !== "public" && (
                      <button type="button" onClick={() => void openAcl(net)} className="btn-secondary min-h-[32px] px-2.5 text-[12px]">
                        <Lock className="h-3 w-3" /> ACL
                      </button>
                    )}
                    <button type="button" onClick={() => void openPricing(net)} className="btn-secondary min-h-[32px] px-2.5 text-[12px]">
                      <Coins className="h-3 w-3" /> Pricing
                    </button>
                    {net.status === "published" && net.visibility !== "private" && (
                      <button type="button" onClick={() => onTestInPlayground(net.slug)} className="btn-secondary min-h-[32px] px-2.5 text-[12px]">
                        <Globe className="h-3 w-3" /> Run
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {net.status === "published" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.unpublishNetwork(net.id);
                          onToast?.("ok", "Network unpublished.");
                          await load();
                        }}
                        className="p-1.5 text-[#8b93a1] hover:text-[#d8a75c]"
                        data-tooltip="Unpublish"
                        aria-label={`Unpublish ${net.slug}`}
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(net)}
                      className="p-1.5 text-[#8b93a1] hover:text-[#e27d7d]"
                      data-tooltip="Delete"
                      aria-label={`Delete ${net.slug}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Publish Modal */}
      {publishTarget && (
        <div className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]">
          <div className="animate-modal-in panel w-full max-w-[440px] rounded-xl bg-[#121418]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Publish {publishTarget.slug}</h2>
              <button type="button" onClick={() => setPublishTarget(null)} className="text-[#8b93a1]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <label className="block space-y-1">
                <span className="text-[12px] text-[#8b93a1]">Immutable semver version</span>
                <input value={versionInput} onChange={(e) => setVersionInput(e.target.value)} className="field-input font-mono" />
              </label>
              {publishTarget.visibility === "discoverable" && (
                <div className="space-y-2 rounded-lg bg-[#0e1013] p-3" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
                  <div className="text-[11.5px] font-medium text-[#b4bac4]">
                    Pricing for v{versionInput.trim() || "next"} (locked once published)
                  </div>
                  <select
                    value={publishPricingMode}
                    onChange={(e) => {
                      const next = e.target.value as StoredNetwork["pricingMode"];
                      setPublishPricingMode(next);
                      if (next === "free_local") setPublishPriceMicro(0);
                    }}
                    className="field-input text-[12.5px]"
                  >
                    <option value="free_local">Free &amp; Open (0 MESH creator fee)</option>
                    <option value="per_execution">Pay Per Run (Hosted)</option>
                    <option value="subscription">Monthly Subscription (Hosted)</option>
                  </select>
                  {publishPricingMode !== "free_local" && (
                    <label className="block space-y-1">
                      <span className="text-[11.5px] text-[#8b93a1]">
                        Price (microcredits · {formatCredits(publishPriceMicro)} MESH)
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={publishPriceMicro}
                        onChange={(e) => setPublishPriceMicro(Math.max(0, Number(e.target.value)))}
                        className="field-input font-mono tabular-nums"
                      />
                    </label>
                  )}
                </div>
              )}
              <label className="block space-y-1">
                <span className="text-[12px] text-[#8b93a1]">Documentation (optional)</span>
                <textarea rows={3} value={docsInput} onChange={(e) => setDocsInput(e.target.value)} className="field-input" />
              </label>
              <button type="button" onClick={() => void handlePublish()} disabled={publishing} className="btn-primary w-full disabled:opacity-50">
                {publishing ? "Publishing…" : "Publish immutable version"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History & Metadata Viewer */}
      {versionsTarget &&
        createPortal(
          <div className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]">
            <div className="animate-modal-in panel max-h-[88vh] w-full max-w-[880px] overflow-auto rounded-xl bg-[#121418]">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#f1f3f5]">
                    Version History · {versionsTarget.slug}
                  </h2>
                  <p className="text-[12px] text-[#8b93a1]">
                    Immutable snapshots of pricing, visibility, limits, and compiled network graph.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVersionsTarget(null)}
                  className="text-[#8b93a1] hover:text-[#f1f3f5]"
                  aria-label="Close version history"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-4 p-5 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-4">
                  {versions.map((v) => {
                    const snap = v.snapshot;
                    const priceLabel =
                      !snap || snap.pricingMode === "free_local" || snap.priceMicrocredits === 0
                        ? "Free"
                        : `${formatCredits(snap.priceMicrocredits)} MESH`;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={async () => {
                          setVersionTab("hocon");
                          setSelectedVer(await api.versionDetail(versionsTarget.id, v.version));
                        }}
                        className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                          selectedVer?.version === v.version
                            ? "bg-[#1d2128] text-[#f1f3f5]"
                            : "text-[#8b93a1] hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[12px]">
                          <span className="font-semibold">v{v.version}</span>
                          <span className="text-[11px] text-[#5cd68d]">{priceLabel}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#8b93a1]">
                          {snap && <span>{snap.visibility}</span>}
                          {snap && <span>·</span>}
                          <span>{v.publishedAt ? new Date(v.publishedAt).toLocaleDateString() : "draft"}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-4 md:col-span-8">
                  {selectedVer && (
                    <>
                      {selectedVer.snapshot && (
                        <div className="grid gap-2.5 rounded-lg bg-[#0e1013] p-4 sm:grid-cols-2">
                          <div>
                            <div className="text-[11px] text-[#8b93a1]">Pricing at publish</div>
                            <div className="mt-0.5 font-mono text-[12.5px] text-[#f1f3f5]">
                              {selectedVer.snapshot.pricingMode} ·{" "}
                              {selectedVer.snapshot.pricingMode === "free_local"
                                ? "Free (BYOK)"
                                : `${formatCredits(selectedVer.snapshot.priceMicrocredits)} MESH`}
                            </div>
                            <div className="text-[11px] text-[#8b93a1]">
                              {selectedVer.snapshot.priceMicrocredits.toLocaleString()} microcredits
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-[#8b93a1]">Visibility &amp; model</div>
                            <div className="mt-0.5 font-mono text-[12.5px] text-[#f1f3f5]">
                              {selectedVer.snapshot.visibility} · {selectedVer.snapshot.modelTier}
                            </div>
                            <div className="text-[11px] text-[#8b93a1]">
                              front: {selectedVer.snapshot.frontAgent} ({selectedVer.snapshot.agentCount} agent
                              {selectedVer.snapshot.agentCount === 1 ? "" : "s"})
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-[#8b93a1]">Execution limits</div>
                            <div className="mt-0.5 font-mono text-[12px] text-[#b4bac4]">
                              {selectedVer.snapshot.maxSteps} steps · depth {selectedVer.snapshot.maxDelegationDepth} ·{" "}
                              {selectedVer.snapshot.maxExecutionSeconds}s · {selectedVer.snapshot.maxTokens} tok
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-[#8b93a1]">Published &amp; integrity</div>
                            <div className="mt-0.5 text-[12px] text-[#b4bac4]">
                              {selectedVer.publishedAt
                                ? new Date(selectedVer.publishedAt).toLocaleString()
                                : "—"}
                            </div>
                            <div className="font-mono text-[11px] text-[#8b93a1]">
                              sha256: {selectedVer.checksumSha256.slice(0, 14)}…
                            </div>
                          </div>
                          {selectedVer.snapshot.activePlans.length > 0 && (
                            <div className="border-t border-white/[0.06] pt-2.5 sm:col-span-2">
                              <div className="mb-1 text-[11px] text-[#8b93a1]">Active pricing plans</div>
                              <div className="flex flex-wrap gap-1.5">
                                {selectedVer.snapshot.activePlans.map((p, idx) => (
                                  <span
                                    key={`${p.name}-${idx}`}
                                    className="rounded bg-[#171a20] px-2 py-0.5 font-mono text-[11px] text-[#b4bac4]"
                                  >
                                    {p.name} · {p.billingMode} · {formatCredits(p.basePriceMicrocredits)} MESH
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex gap-1.5">
                          {(["hocon", "json", "links"] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setVersionTab(t)}
                              className={`rounded-md px-2.5 py-1 font-mono text-[11.5px] ${
                                versionTab === t
                                  ? "bg-[#1d2128] text-[#f1f3f5]"
                                  : "text-[#8b93a1] hover:bg-white/[0.04]"
                              }`}
                            >
                              {t === "hocon" ? "HOCON" : t === "json" ? "Resolved JSON" : "Links JSON"}
                            </button>
                          ))}
                        </div>
                        <pre className="max-h-[320px] overflow-auto rounded-lg bg-[#0b0c0e] p-4 font-mono text-[12px] text-[#b4bac4]">
                          {versionTab === "hocon"
                            ? selectedVer.hoconSource
                            : versionTab === "json"
                              ? JSON.stringify(selectedVer.resolvedJson, null, 2)
                              : selectedVer.linksJson
                                ? JSON.stringify(selectedVer.linksJson, null, 2)
                                : "No peer links in this version."}
                        </pre>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Pricing Plan Builder Modal */}
      {pricingTarget && (
        <div className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]">
          <div className="animate-modal-in panel max-h-[88vh] w-full max-w-[600px] overflow-auto rounded-xl bg-[#121418]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Pricing Plan · {pricingTarget.slug}</h2>
                <p className="text-[12px] text-[#8b93a1]">
                  Each agent has one active plan (1 MESH = 1,000,000 microcredits). Updating the price on a published agent automatically bumps its version.
                </p>
              </div>
              <button type="button" onClick={() => setPricingTarget(null)} className="text-[#8b93a1]" aria-label="Close pricing dialog">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-5 p-5">
              <form onSubmit={createPlan} className="space-y-3 rounded-lg bg-[#0e1013] p-4" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="text-[12px] text-[#8b93a1]">Plan name</span>
                    <input
                      required
                      minLength={2}
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="Pro Usage"
                      className="field-input"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-[#8b93a1]">Billing mode</span>
                    <select
                      value={planMode}
                      onChange={(e) => setPlanMode(e.target.value as typeof planMode)}
                      className="field-input"
                    >
                      <option value="free">free (local / zero cost)</option>
                      <option value="per_invocation">per_invocation (flat per run)</option>
                      <option value="usage_based">usage_based (base + per 1k tokens)</option>
                      <option value="monthly_subscription">monthly_subscription</option>
                    </select>
                  </label>
                </div>

                {planMode !== "free" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-[12px] text-[#8b93a1]">
                        Base price (microcredits) · <span className="font-mono text-[#b4bac4]">{formatCredits(planBaseMicro)} MESH</span>
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={planBaseMicro}
                        onChange={(e) => setPlanBaseMicro(Math.max(0, Number(e.target.value)))}
                        className="field-input font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[12px] text-[#8b93a1]">Per tool call (microcredits)</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={planToolMicro}
                        onChange={(e) => setPlanToolMicro(Math.max(0, Number(e.target.value)))}
                        className="field-input font-mono"
                      />
                    </label>
                  </div>
                )}

                {planMode === "usage_based" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-[12px] text-[#8b93a1]">Per 1k input tokens (microcredits)</span>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={planInMicro}
                        onChange={(e) => setPlanInMicro(Math.max(0, Number(e.target.value)))}
                        className="field-input font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[12px] text-[#8b93a1]">Per 1k output tokens (microcredits)</span>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={planOutMicro}
                        onChange={(e) => setPlanOutMicro(Math.max(0, Number(e.target.value)))}
                        className="field-input font-mono"
                      />
                    </label>
                  </div>
                )}

                {planMode === "monthly_subscription" && (
                  <label className="block space-y-1">
                    <span className="text-[12px] text-[#8b93a1]">Monthly invocation allowance (optional)</span>
                    <input
                      type="number"
                      min={1}
                      value={planAllowance}
                      onChange={(e) => setPlanAllowance(e.target.value)}
                      placeholder="Leave blank for unlimited"
                      className="field-input font-mono"
                    />
                  </label>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  {editingPlanId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPlanId(null);
                        setPlanName("");
                      }}
                      className="btn-secondary"
                    >
                      Cancel edit
                    </button>
                  )}
                  <button type="submit" disabled={savingPlan || !planName.trim()} className="btn-primary disabled:opacity-50">
                    {savingPlan
                      ? "Saving…"
                      : pricingTarget.latestPublishedVersion
                        ? "Update price & bump version"
                        : "Save pricing plan"}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <div className="text-[12px] font-medium text-[#b4bac4]">Plans ({plans.length})</div>
                {plans.length === 0 ? (
                  <p className="text-[13px] text-[#8b93a1]">No custom pricing plans created yet.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06] rounded-lg bg-[#0e1013]" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
                    {plans.map((p) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]">
                        <div className={p.isActive === false ? "opacity-55" : ""}>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-[#f1f3f5]">{p.name}</span>
                            {p.isActive === false && (
                              <span className="rounded bg-[#171a20] px-1.5 py-0.5 font-mono text-[11px] text-[#8b93a1]">
                                inactive
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[12px] text-[#8b93a1]">
                            {p.billingMode} · base {formatCredits(p.basePriceMicrocredits)} MESH
                            {p.per1kInputMicrocredits > 0 ? ` · in ${p.per1kInputMicrocredits}/1k` : ""}
                            {p.per1kOutputMicrocredits > 0 ? ` · out ${p.per1kOutputMicrocredits}/1k` : ""}
                            {p.toolCallMicrocredits > 0 ? ` · tool ${p.toolCallMicrocredits}` : ""}
                            {p.monthlyAllowanceInvocations ? ` · ${p.monthlyAllowanceInvocations}/mo` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlanId(p.id);
                              setPlanName(p.name);
                              setPlanMode(p.billingMode as typeof planMode);
                              setPlanBaseMicro(p.basePriceMicrocredits);
                              setPlanInMicro(p.per1kInputMicrocredits);
                              setPlanOutMicro(p.per1kOutputMicrocredits);
                              setPlanToolMicro(p.toolCallMicrocredits);
                              setPlanAllowance(p.monthlyAllowanceInvocations ? String(p.monthlyAllowanceInvocations) : "");
                            }}
                            className="btn-secondary min-h-[28px] px-2 text-[12px]"
                          >
                            Edit
                          </button>
                          {p.isActive !== false ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deactivatePricingPlan(pricingTarget.id, p.id);
                                setPlans((await api.listPricingPlans(pricingTarget.id, true)).plans);
                                onToast?.("ok", `Deactivated plan "${p.name}".`);
                              }}
                              className="btn-secondary min-h-[28px] px-2 text-[12px] text-[#e8a3a3]"
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updatePricingPlan(pricingTarget.id, p.id, { isActive: true });
                                setPlans((await api.listPricingPlans(pricingTarget.id, true)).plans);
                                onToast?.("ok", `Reactivated plan "${p.name}".`);
                              }}
                              className="btn-secondary min-h-[28px] px-2 text-[12px] text-[#5cd68d]"
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Private Network ACL Modal */}
      {aclTarget && (
        <div className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]">
          <div className="animate-modal-in panel w-full max-w-[480px] rounded-xl bg-[#121418]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <h2 className="text-[15px] font-semibold text-[#f1f3f5]">ACL · {aclTarget.slug}</h2>
              <button type="button" onClick={() => setAclTarget(null)} className="text-[#8b93a1]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <form onSubmit={grantAcl} className="flex gap-2">
                <input
                  type="email"
                  required
                  value={aclEmail}
                  onChange={(e) => setAclEmail(e.target.value)}
                  placeholder="user@domain.com"
                  className="field-input flex-1"
                />
                <select value={aclPerm} onChange={(e) => setAclPerm(e.target.value as typeof aclPerm)} className="field-input w-28">
                  <option value="read">read</option>
                  <option value="execute">execute</option>
                  <option value="manage">manage</option>
                </select>
                <button type="submit" className="btn-primary">Grant</button>
              </form>
              <div className="divide-y divide-white/[0.06]">
                {acls.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2 text-[12px]">
                    <span className="font-mono text-[#b4bac4]">
                      {p.granteeEmail} · <strong className="text-[#f1f3f5]">{p.permission}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.revokeNetworkPermission(aclTarget.id, p.granteeUserId, p.permission);
                        setAcls((await api.listNetworkPermissions(aclTarget.id)).permissions);
                      }}
                      className="text-[#8b93a1] hover:text-[#e27d7d]"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.slug ?? ""}"?`}
        description="This removes the network draft and stops serving it. Published versions and references will be deleted."
        confirmLabel="Delete network"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          void api.deleteNetwork(target.id).then(async () => {
            onToast?.("ok", `Deleted network "${target.slug}".`);
            await load();
          });
        }}
      />
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </div>
  );
}

function bumpPatch(version: string): string {
  const parts = version.split(".").map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "1.0.1";
  return `${parts[0]}.${parts[1]}.${(parts[2] ?? 0) + 1}`;
}
