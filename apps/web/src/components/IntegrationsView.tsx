import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, Play, Plus, Radar, Trash2, X } from "lucide-react";
import {
  api,
  ApiError,
  type DiscoveredMcpTool,
  type PublicUser,
  type StoredMcpIntegration,
} from "../api";
import { HelpCard } from "./HelpCard";

export function IntegrationsView({
  manifest,
  user,
  onToast,
}: {
  manifest: Record<string, unknown> | null;
  user: PublicUser | null;
  onToast: (tone: "ok" | "error", msg: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [items, setItems] = useState<StoredMcpIntegration[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("https://");
  const [description, setDescription] = useState("");
  const [authMode, setAuthMode] = useState<"none" | "bearer_env" | "oauth" | "custom_header">("none");
  const [authEnvRef, setAuthEnvRef] = useState("");
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [previewTools, setPreviewTools] = useState<DiscoveredMcpTool[]>([]);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [requiresWriteConfirm, setRequiresWriteConfirm] = useState(true);
  const [consented, setConsented] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Discovery & Test Tool Drawer
  const [activeMcp, setActiveMcp] = useState<StoredMcpIntegration | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredMcpTool[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [testToolName, setTestToolName] = useState("");
  const [testArgsJson, setTestArgsJson] = useState("{}");
  const [testIsWrite, setTestIsWrite] = useState(false);
  const [testConfirmed, setTestConfirmed] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [callingTool, setCallingTool] = useState(false);

  const canManage = user && (user.role === "developer" || user.role === "admin");

  async function loadMcps() {
    if (!canManage) return;
    try {
      const res = await api.listMcpIntegrations();
      setItems(res.integrations);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadMcps();
  }, [user?.id, user?.role]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createMcpIntegration({
        name: name.trim().toLowerCase(),
        endpointUrl: endpointUrl.trim(),
        description: description.trim(),
        authMode,
        authEnvRef: authMode === "bearer_env" && authEnvRef.trim() ? authEnvRef.trim().toUpperCase() : null,
        approvedTools: selectedTools,
        requiresWriteConfirmation: requiresWriteConfirm,
        userConsented: consented,
      });
      onToast("ok", `Registered MCP server "${name.trim().toLowerCase()}".`);
      setName("");
      setEndpointUrl("https://");
      setDescription("");
      setAuthEnvRef("");
      setSelectedTools([]);
      setPreviewTools([]);
      setShowForm(false);
      await loadMcps();
    } catch (err) {
      onToast("error", err instanceof ApiError ? err.message : "Failed to register MCP server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function revoke(id: string) {
    try {
      await api.revokeMcpIntegration(id);
      onToast("ok", "MCP integration revoked.");
      if (activeMcp?.id === id) setActiveMcp(null);
      await loadMcps();
    } catch (err) {
      onToast("error", err instanceof ApiError ? err.message : "Failed to revoke integration.");
    }
  }

  async function runDiscover(item: StoredMcpIntegration) {
    setActiveMcp(item);
    setDiscovered([]);
    setTestOutput(null);
    setTestToolName(item.approvedTools[0] ?? "");
    setDiscovering(true);
    try {
      const res = await api.discoverMcpTools(item.id);
      setDiscovered(res.tools);
      if (res.tools[0]) setTestToolName(res.tools[0].name);
      onToast("ok", `Discovered ${res.tools.length} tool(s) from ${item.name}.`);
    } catch (err) {
      onToast("error", err instanceof ApiError ? err.message : "Discovery failed.");
    } finally {
      setDiscovering(false);
    }
  }

  async function toggleApprovedTool(toolName: string) {
    if (!activeMcp) return;
    const has = activeMcp.approvedTools.includes(toolName);
    const next = has
      ? activeMcp.approvedTools.filter((t) => t !== toolName)
      : [...activeMcp.approvedTools, toolName];
    try {
      const res = await api.updateMcpTools(activeMcp.id, next);
      setActiveMcp(res.integration);
      await loadMcps();
      onToast("ok", has ? `Removed ${toolName} from allowlist.` : `Approved ${toolName}.`);
    } catch (err) {
      onToast("error", err instanceof ApiError ? err.message : "Failed to update tool allowlist.");
    }
  }

  async function runTestTool(e: FormEvent) {
    e.preventDefault();
    if (!activeMcp || !testToolName.trim()) return;
    let parsedArgs: Record<string, unknown>;
    try {
      parsedArgs = JSON.parse(testArgsJson || "{}") as Record<string, unknown>;
    } catch {
      onToast("error", "Tool arguments must be valid JSON.");
      return;
    }
    setCallingTool(true);
    setTestOutput(null);
    try {
      const res = await api.testMcpTool(activeMcp.id, {
        toolName: testToolName.trim(),
        args: parsedArgs,
        isWriteOperation: testIsWrite,
        writeConfirmed: testConfirmed,
        idempotencyKey: testIsWrite ? `test-${Date.now()}` : undefined,
      });
      setTestOutput(JSON.stringify(res.result, null, 2));
      onToast("ok", `Tool "${testToolName.trim()}" executed.`);
    } catch (err) {
      setTestOutput(`ERROR: ${err instanceof ApiError ? err.message : "Tool call failed."}`);
      onToast("error", err instanceof ApiError ? err.message : "Tool call failed.");
    } finally {
      setCallingTool(false);
    }
  }

  return (
    <div className="animate-view-in space-y-7">
      <header className="space-y-1.5">
        <h1 className="display-title text-[28px] font-semibold text-[#f1f3f5]">Integrations</h1>
        <p className="body-copy text-[14px] text-[#8b93a1]">
          Live WWAW discovery manifest and authorized Model Context Protocol (MCP) tool servers.
        </p>
      </header>

      {/* MCP Registry */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[#f1f3f5]">MCP Tool Servers</h2>
            <HelpCard
              title="Model Context Protocol (MCP)"
              badge="Security"
              body="Register HTTPS Streamable HTTP JSON-RPC servers. Auth tokens are referenced by backend environment variable name only (never raw secrets), SSRF private IPs are blocked, and write operations require explicit confirmation."
              example="GITHUB_MCP_TOKEN"
            />
          </div>
          {canManage && (
            <button type="button" onClick={() => setShowForm((s) => !s)} className="btn-primary">
              <Plus className="h-4 w-4 -ml-0.5" />
              {showForm ? "Close form" : "Register MCP server"}
            </button>
          )}
        </div>

        {showForm && canManage && (
          <form onSubmit={handleCreate} className="panel grid gap-3 rounded-xl p-5 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Slug name</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                placeholder="github-mcp"
                className="field-input font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">HTTPS endpoint URL</span>
              <input
                required
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="field-input font-mono"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[12px] text-[#8b93a1]">Description</span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Issue lookup and PR inspection tools"
                className="field-input"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[12px] text-[#8b93a1]">Auth mode</span>
              <select
                value={authMode}
                onChange={(e) => setAuthMode(e.target.value as typeof authMode)}
                className="field-input"
              >
                <option value="none">none (public read-only)</option>
                <option value="bearer_env">bearer_env (server env var ref)</option>
                <option value="oauth">oauth</option>
                <option value="custom_header">custom_header</option>
              </select>
            </label>
            {authMode === "bearer_env" && (
              <label className="space-y-1">
                <span className="text-[12px] text-[#8b93a1]">Env var name (never a raw key)</span>
                <input
                  value={authEnvRef}
                  onChange={(e) => setAuthEnvRef(e.target.value.toUpperCase())}
                  placeholder="GITHUB_MCP_TOKEN"
                  className="field-input font-mono"
                />
              </label>
            )}
            <div className="space-y-2 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[#8b93a1]">
                  Tools are discovered directly from <code className="font-mono text-[#b4bac4]">/mcp</code> (<code className="font-mono">tools/list</code>) — leave unchecked to auto-allow all read-only tools.
                </span>
                <button
                  type="button"
                  disabled={previewBusy || !endpointUrl.trim()}
                  onClick={async () => {
                    setPreviewBusy(true);
                    try {
                      const res = await api.previewDiscoverMcpTools(endpointUrl.trim());
                      setPreviewTools(res.tools);
                      setSelectedTools(res.tools.filter((t) => !t.isWriteOperation).map((t) => t.name));
                      onToast("ok", `Discovered ${res.tools.length} tool(s) from /mcp.`);
                    } catch (err) {
                      onToast("error", err instanceof ApiError ? err.message : "Could not discover tools from /mcp.");
                    } finally {
                      setPreviewBusy(false);
                    }
                  }}
                  className="btn-secondary min-h-[30px] px-3 text-xs"
                >
                  {previewBusy ? "Discovering…" : "Discover from /mcp"}
                </button>
              </div>
              {previewTools.length > 0 && (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {previewTools.map((tool) => {
                    const checked = selectedTools.includes(tool.name);
                    return (
                      <label key={tool.name} className="flex cursor-pointer items-start gap-2 rounded-lg bg-[#0e1013] px-2.5 py-2 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTools((prev) =>
                              checked ? prev.filter((t) => t !== tool.name) : [...prev, tool.name],
                            )
                          }
                          className="mt-0.5 h-3.5 w-3.5 accent-[#5cd68d]"
                        />
                        <div>
                          <div className="font-mono text-[#f1f3f5]">
                            {tool.name}{" "}
                            {tool.isWriteOperation && (
                              <span className="rounded bg-[#d8a75c]/15 px-1.5 py-0.5 text-xs text-[#d8a75c]">Write op</span>
                            )}
                          </div>
                          {tool.description && <div className="text-xs text-[#8b93a1]">{tool.description}</div>}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-5 sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#b4bac4]">
                <input
                  type="checkbox"
                  checked={requiresWriteConfirm}
                  onChange={(e) => setRequiresWriteConfirm(e.target.checked)}
                  className="h-4 w-4 accent-[#f1f3f5]"
                />
                Require explicit confirmation for write calls
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#b4bac4]">
                <input
                  type="checkbox"
                  checked={consented}
                  onChange={(e) => setConsented(e.target.checked)}
                  className="h-4 w-4 accent-[#f1f3f5]"
                />
                Approve contacting this MCP endpoint
              </label>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
                {submitting ? "Registering…" : "Save MCP integration"}
              </button>
            </div>
          </form>
        )}

        <div className="panel overflow-hidden rounded-xl">
          {!canManage ? (
            <div className="px-5 py-6 text-[13px] text-[#8b93a1]">
              Sign in with a developer or admin account to register and manage MCP tool servers.
            </div>
          ) : items.length === 0 ? (
            <div className="px-5 py-6 text-[13px] text-[#8b93a1]">
              No MCP servers registered yet. Add one above to attach approved tools to your agents.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {items.map((item) => (
                <div key={item.id} className="row-hover flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-medium text-[#f1f3f5]">{item.name}</span>
                      <span
                        className={`text-[12px] font-medium ${
                          item.status === "active"
                            ? "text-[#5cd68d]"
                            : item.status === "revoked"
                              ? "text-[#e27d7d]"
                              : "text-[#d8a75c]"
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.requiresWriteConfirmation && (
                        <span className="font-mono text-[12px] text-[#8b93a1]">write-confirm</span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[12px] text-[#8b93a1]">{item.endpointUrl}</div>
                    {item.approvedTools.length > 0 && (
                      <div className="font-mono text-[12px] text-[#b4bac4]">
                        approved: {item.approvedTools.join(", ")}
                      </div>
                    )}
                  </div>
                  {item.status !== "revoked" && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void runDiscover(item)}
                        className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
                      >
                        <Radar className="h-3.5 w-3.5" /> Discover & Test
                      </button>
                      <button type="button" onClick={() => void revoke(item.id)} className="btn-secondary min-h-[32px] px-2.5 text-[12px]">
                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Live MCP Discovery & Test Tool Call Modal */}
      {activeMcp && (
        <div className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]">
          <div className="animate-modal-in panel max-h-[88vh] w-full max-w-[700px] overflow-auto rounded-xl bg-[#121418]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[#f1f3f5]">
                  MCP Inspector · <span className="font-mono">{activeMcp.name}</span>
                </h3>
                <p className="font-mono text-[12px] text-[#8b93a1]">{activeMcp.endpointUrl}</p>
              </div>
              <button type="button" onClick={() => setActiveMcp(null)} className="text-[#8b93a1]" aria-label="Close MCP inspector">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-5 p-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#b4bac4]">
                    Discovered tools ({discovered.length})
                  </span>
                  <button
                    type="button"
                    disabled={discovering}
                    onClick={() => void runDiscover(activeMcp)}
                    className="btn-secondary min-h-[30px] px-2.5 text-[12px]"
                  >
                    {discovering ? "Discovering…" : "Refresh tools/list"}
                  </button>
                </div>
                {discovered.length === 0 ? (
                  <p className="text-[13px] text-[#8b93a1]">
                    {discovering
                      ? "Querying MCP server tools/list…"
                      : "No tools discovered yet. Ensure the endpoint implements MCP Streamable HTTP JSON-RPC."}
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06] rounded-lg bg-[#0e1013]" style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}>
                    {discovered.map((t) => {
                      const approved = activeMcp.approvedTools.includes(t.name);
                      return (
                        <div key={t.name} className="space-y-1.5 px-4 py-3 text-[12px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-medium text-[#f1f3f5]">{t.name}</span>
                            <button
                              type="button"
                              onClick={() => void toggleApprovedTool(t.name)}
                              className={`rounded px-2 py-1 font-medium ${
                                approved ? "bg-[#5cd68d]/15 text-[#5cd68d]" : "bg-[#171a20] text-[#b4bac4]"
                              }`}
                            >
                              {approved ? "Approved" : "Approve"}
                            </button>
                          </div>
                          {t.description && <p className="text-[#8b93a1]">{t.description}</p>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <form onSubmit={runTestTool} className="space-y-3 border-t border-white/[0.06] pt-4">
                <div className="text-[12px] font-medium text-[#b4bac4]">Test Tool Call (JSON-RPC tools/call)</div>
                <input
                  value={testToolName}
                  onChange={(e) => setTestToolName(e.target.value)}
                  placeholder="tool_name"
                  className="field-input font-mono text-[12px]"
                />
                <textarea
                  rows={3}
                  value={testArgsJson}
                  onChange={(e) => setTestArgsJson(e.target.value)}
                  placeholder='{"query": "example"}'
                  className="field-input font-mono text-[12px]"
                />
                <div className="flex flex-wrap gap-4 text-[12px] text-[#b4bac4]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={testIsWrite}
                      onChange={(e) => setTestIsWrite(e.target.checked)}
                      className="accent-[#f1f3f5]"
                    />
                    Write operation (requires confirmation + idempotency key)
                  </label>
                  {testIsWrite && (
                    <label className="flex items-center gap-2 text-[#d8a75c]">
                      <input
                        type="checkbox"
                        checked={testConfirmed}
                        onChange={(e) => setTestConfirmed(e.target.checked)}
                        className="accent-[#d8a75c]"
                      />
                      I explicitly confirm this write call
                    </label>
                  )}
                </div>
                <button type="submit" disabled={callingTool || !testToolName.trim()} className="btn-primary disabled:opacity-50">
                  <Play className="h-3.5 w-3.5" />
                  {callingTool ? "Calling…" : "Execute tool"}
                </button>
                {testOutput && (
                  <pre className="max-h-[220px] overflow-auto rounded-lg bg-[#0b0c0e] p-3 font-mono text-[12px] text-[#b4bac4]">
                    {testOutput}
                  </pre>
                )}
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Live WWAW Manifest */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[#f1f3f5]">Live WWAW Manifest</h2>
            <HelpCard
              title="Worldwide Agentic Web Manifest"
              badge="WWAW 0.3"
              body="This CORS-enabled JSON index lists every public network hosted by this AgentMesh instance so external sites and browsers can discover and load them without custom API glue. Private networks are never exposed here."
              example="/.well-known/agent-manifest.json"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(`${window.location.origin}/.well-known/agent-manifest.json`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            data-tooltip="Copy manifest URL"
            style={{ cursor: "copy" }}
            className="btn-secondary min-h-[32px] px-2.5 text-[12px]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#5cd68d]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied URL" : "Copy URL"}
          </button>
        </div>
        <div className="panel overflow-x-auto rounded-xl bg-[#0e1013] p-5">
          <pre className="font-mono text-[12px] leading-relaxed text-[#b4bac4]">
            {manifest
              ? JSON.stringify(manifest, null, 2)
              : "Manifest unavailable — verify the Control Plane API and database connection."}
          </pre>
        </div>
      </section>
    </div>
  );
}
