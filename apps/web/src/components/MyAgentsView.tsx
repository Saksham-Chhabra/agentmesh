import { useEffect, useState } from "react";
import {
  Boxes,
  CheckCircle2,
  Edit3,
  Globe,
  Plus,
  Rocket,
  Trash2,
  AlertTriangle,
  Archive,
  X,
} from "lucide-react";
import { api, ApiError, type StoredNetwork } from "../api";

export function MyAgentsView({
  onCreateNew,
  onEdit,
  onTestInPlayground,
}: {
  onCreateNew: () => void;
  onEdit: (network: StoredNetwork) => void;
  onTestInPlayground: (slug: string) => void;
}) {
  const [networks, setNetworks] = useState<StoredNetwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [publishTarget, setPublishTarget] = useState<StoredNetwork | null>(null);
  const [versionInput, setVersionInput] = useState("1.0.0");
  const [docsInput, setDocsInput] = useState("");
  const [publishing, setPublishing] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listNetworks();
      setNetworks(res.networks);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load your agent networks.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function remove(id: string) {
    try {
      await api.deleteNetwork(id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete network.");
    }
  }

  async function unpublish(id: string) {
    setError(null);
    try {
      await api.unpublishNetwork(id);
      setNotice("Network unpublished and removed from public WWAW manifest.");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to unpublish network.");
    }
  }

  async function handlePublish() {
    if (!publishTarget) return;
    setPublishing(true);
    setError(null);
    try {
      const res = await api.publishNetwork(publishTarget.id, {
        version: versionInput.trim(),
        documentationMd: docsInput.trim() || undefined,
      });
      setNotice(
        res.publicUrls
          ? `Published ${publishTarget.slug}@${res.version.version} — live at ${res.publicUrls.manifest}`
          : `Published private ${publishTarget.slug}@${res.version.version} (stored securely, never publicly exposed).`,
      );
      setPublishTarget(null);
      setDocsInput("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Publish failed.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">My Agents</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Manage drafts, publish immutable WWAW versions, and launch networks in the browser runtime.
          </p>
        </div>
        <button
          onClick={onCreateNew}
          className="btn-primary"
        >
          <Plus className="h-4 w-4 -ml-0.5" /> New network
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {!loading && networks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/60 p-10 text-center">
          <Boxes className="mx-auto h-8 w-8 text-zinc-600" />
          <div className="mt-3 text-sm font-medium text-zinc-200">No agent networks yet</div>
          <p className="mt-1 text-xs text-zinc-500">
            Open Agent Studio to compose your first Neuro SAN-compatible multi-agent network.
          </p>
          <button
            onClick={onCreateNew}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" /> Create in Studio
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {networks.map((net) => {
            const valid = net.lastValidation?.valid ?? false;
            return (
              <div
                key={net.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-800/90 bg-zinc-950/70 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-zinc-100">{net.title}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-indigo-300">{net.slug}</div>
                    </div>
                    <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                      {net.visibility}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-zinc-400">
                    {net.description || "No description."}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-zinc-500">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${
                        valid ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {valid ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                      {valid ? "valid" : "issues"}
                    </span>
                    <span>status: {net.status}</span>
                    {net.latestPublishedVersion && (
                      <span className="text-indigo-300">v{net.latestPublishedVersion}</span>
                    )}
                    <span>front: {net.frontAgent ?? "—"}</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => onEdit(net)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                    >
                      <Edit3 className="h-3 w-3" /> Studio
                    </button>
                    <button
                      disabled={!valid}
                      onClick={() => {
                        setPublishTarget(net);
                        setVersionInput(net.latestPublishedVersion ? bumpPatch(net.latestPublishedVersion) : "1.0.0");
                      }}
                      className="btn-primary min-h-[32px] px-2.5 text-[12px] disabled:opacity-40"
                    >
                      <Rocket className="h-3 w-3" /> Publish
                    </button>
                    {net.status === "published" && net.visibility !== "private" && (
                      <button
                        onClick={() => onTestInPlayground(net.slug)}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Globe className="h-3 w-3" /> Run
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1">
                    {net.status === "published" && (
                      <button
                        onClick={() => void unpublish(net.id)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-zinc-400 hover:text-amber-300"
                        title="Unpublish"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => void remove(net.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-zinc-500 hover:text-rose-300"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {publishTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="animate-fade-in w-full max-w-md rounded-xl border border-zinc-800 bg-[#0f1014] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h2 className="text-sm font-semibold text-zinc-100">
                Publish {publishTarget.slug}
              </h2>
              <button onClick={() => setPublishTarget(null)} className="text-zinc-400 hover:text-zinc-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
                Visibility:{" "}
                <strong className="font-mono uppercase text-zinc-200">{publishTarget.visibility}</strong>.{" "}
                {publishTarget.visibility === "private"
                  ? "Artifacts remain strictly in private DB storage and are never emitted to public manifests."
                  : "Generates immutable network.json, agent-manifest.json, and links.json (when peers exist) served with CORS *."}
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-400">Semver Version (immutable)</span>
                <input
                  value={versionInput}
                  onChange={(e) => setVersionInput(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-400">Documentation / Release Notes (optional)</span>
                <textarea
                  rows={3}
                  value={docsInput}
                  onChange={(e) => setDocsInput(e.target.value)}
                  placeholder="Describe usage, expected inputs, and peer dependencies."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                />
              </label>
              <button
                onClick={() => void handlePublish()}
                disabled={publishing || !versionInput.trim()}
                className="btn-primary w-full disabled:opacity-50"
              >
                {publishing ? "Publishing..." : "Publish Immutable Version"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function bumpPatch(version: string): string {
  const parts = version.split(".").map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "1.0.1";
  return `${parts[0]}.${parts[1]}.${(parts[2] ?? 0) + 1}`;
}
