import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, ExternalLink, Play, Search, Star, User, X } from "lucide-react";
import { api, formatCredits, type MarketplaceListingItem, type PublicUser } from "../api";
import { ContextMenu, type ContextMenuState } from "./ContextMenu";

const BADGE_LABEL: Record<MarketplaceListingItem["executionBadge"], string> = {
  browser_public: "Browser public",
  hosted_paid: "Hosted paid",
  private_auth: "Private auth",
  hybrid: "Hybrid",
};

export function MarketplaceSection({
  user,
  onRunNetwork,
  onCreateNew,
  onOpenCreator,
  lockedBadge,
  heading = "Marketplace",
  hideBadgeFilter = false,
}: {
  user: PublicUser | null;
  onRunNetwork: (slug: string) => void;
  onCreateNew: () => void;
  onOpenCreator?: (handle: string) => void;
  lockedBadge?: "browser_public" | "hosted_paid" | "hybrid";
  heading?: string;
  hideBadgeFilter?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [badge, setBadge] = useState(lockedBadge ?? "all");
  const [items, setItems] = useState<MarketplaceListingItem[]>([]);
  const [categories, setCategories] = useState<Array<{ category: string; count: number }>>([]);
  const [loading, setLoading] = useState(true);

  const [detailSlug, setDetailSlug] = useState<string | null>(null);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof api.marketplaceDetail>> | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [subNotice, setSubNotice] = useState<string | null>(null);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  async function loadCatalog() {
    setLoading(true);
    try {
      const res = await api.marketplace({ q: query, category, executionBadge: badge });
      setItems(res.items);
      setCategories(res.categories);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setBadge(lockedBadge ?? "all");
  }, [lockedBadge]);

  useEffect(() => {
    const t = setTimeout(() => void loadCatalog(), 150);
    return () => clearTimeout(t);
  }, [query, category, badge]);

  useEffect(() => {
    if (!detailSlug) {
      setDetail(null);
      return;
    }
    void api.marketplaceDetail(detailSlug).then(setDetail).catch(() => setDetail(null));
  }, [detailSlug]);

  async function submitReview() {
    if (!detailSlug) return;
    setReviewNotice(null);
    try {
      await api.postReview(detailSlug, { rating: reviewRating, comment: reviewComment });
      setReviewComment("");
      setReviewNotice("Review saved.");
      const updated = await api.marketplaceDetail(detailSlug);
      setDetail(updated);
      void loadCatalog();
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : "Could not submit review.");
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#f1f3f5]">{heading}</h2>
        <span className="font-mono text-[12px] tabular-nums text-[#8b93a1]">{items.length} listed</span>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d7584]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search agent networks…"
            className="field-input pl-9"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="field-input w-auto min-w-[150px]"
          aria-label="Filter by category"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.count})
            </option>
          ))}
        </select>
        {!hideBadgeFilter && (
          <select
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            className="field-input w-auto min-w-[160px]"
            aria-label="Filter by execution mode"
          >
            <option value="all">All runtimes</option>
            <option value="browser_public">Browser public</option>
            <option value="hosted_paid">Hosted paid</option>
            <option value="hybrid">Hybrid</option>
          </select>
        )}
      </div>

      {/* Catalog Surface */}
      <div className="panel overflow-hidden rounded-xl">
        {!loading && items.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-4 px-5 py-7 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-[#f1f3f5]">
                {lockedBadge === "browser_public"
                  ? "No public agents published yet"
                  : lockedBadge === "hosted_paid"
                    ? "No paid agents published yet"
                    : "No matching published networks"}
              </p>
              <p className="text-[13px] text-[#8b93a1]">
                {user && (user.role === "developer" || user.role === "admin")
                  ? "Publish a network from Studio to list it here."
                  : "Once a developer publishes an agent here, you'll be able to inspect and run it immediately."}
              </p>
            </div>
            {user && (user.role === "developer" || user.role === "admin") && (
              <button type="button" onClick={onCreateNew} className="btn-secondary shrink-0">
                Create network
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {items.map((item) => (
              <div
                key={item.networkId}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const manifestUrl = `${window.location.origin}/.well-known/agent-manifest.json`;
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    items: [
                      {
                        id: "details",
                        label: "View Details",
                        icon: <ExternalLink className="h-3.5 w-3.5" />,
                        action: () => setDetailSlug(item.slug),
                      },
                      {
                        id: "run",
                        label: "Run in Playground",
                        icon: <Play className="h-3.5 w-3.5" />,
                        action: () => onRunNetwork(item.slug),
                      },
                      {
                        id: "copy-manifest",
                        label: "Copy manifest URL",
                        icon: <Copy className="h-3.5 w-3.5" />,
                        action: () => {
                          void navigator.clipboard.writeText(manifestUrl);
                        },
                      },
                      {
                        id: "copy-slug",
                        label: "Copy slug",
                        hint: item.slug,
                        icon: <Copy className="h-3.5 w-3.5" />,
                        action: () => {
                          void navigator.clipboard.writeText(item.slug);
                        },
                      },
                      ...(item.creatorHandle && onOpenCreator
                        ? [
                            {
                              id: "creator",
                              label: `View @${item.creatorHandle}`,
                              icon: <User className="h-3.5 w-3.5" />,
                              dividerBefore: true,
                              action: () => onOpenCreator(item.creatorHandle!),
                            },
                          ]
                        : []),
                    ],
                  });
                }}
                className="row-hover flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors duration-150"
              >
                <button
                  type="button"
                  onClick={() => setDetailSlug(item.slug)}
                  className="min-w-0 flex-1 space-y-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-medium text-[#f1f3f5]">{item.title}</span>
                    <span className="font-mono text-[12px] text-[#8b93a1]">
                      v{item.latestPublishedVersion}
                    </span>
                    <span
                      className="rounded px-2 py-0.5 text-[12px] font-medium text-[#b4bac4]"
                      style={{ backgroundColor: "rgba(255,255,255,0.06)" }}
                    >
                      {BADGE_LABEL[item.executionBadge]}
                    </span>
                    {item.hasExternalTools && (
                      <span className="text-[12px] text-[#d8a75c]">External tools</span>
                    )}
                  </div>
                  <p className="truncate text-[13px] text-[#8b93a1]">{item.description}</p>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] tabular-nums text-[#8b93a1]">
                    {item.creatorHandle && onOpenCreator ? (
                      <span
                        role="link"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenCreator(item.creatorHandle!);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.stopPropagation();
                            onOpenCreator(item.creatorHandle!);
                          }
                        }}
                        className="text-[#8db3d1] hover:underline"
                      >
                        @{item.creatorHandle}
                      </span>
                    ) : (
                      <span>{item.creatorHandle ? `@${item.creatorHandle}` : item.creatorName}</span>
                    )}
                    <span>
                      {item.pricingMode === "free_local"
                        ? "Free (BYOK)"
                        : item.pricingMode === "subscription"
                          ? `Monthly plan · ${formatCredits(item.priceMicrocredits)} MESH`
                          : `${formatCredits(item.priceMicrocredits)} MESH / run`}
                    </span>
                    {item.avgRating !== null && (
                      <span className="inline-flex items-center gap-1 text-[#d8a75c]">
                        <Star className="h-3 w-3 fill-current" />
                        {item.avgRating} ({item.reviewCount})
                      </span>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailSlug(item.slug)}
                    className="btn-secondary"
                  >
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onRunNetwork(item.slug)}
                    className="btn-primary"
                  >
                    <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
                    Run
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Listing Detail Modal — portaled to document.body so parent transforms/spacing never offset it */}
      {detailSlug &&
        createPortal(
          <div
            className="animate-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDetailSlug(null);
            }}
          >
            <div className="animate-modal-in panel max-h-[85vh] w-full max-w-[640px] overflow-auto rounded-xl bg-[#121418]">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
              <div>
                <h3 className="text-[16px] font-semibold text-[#f1f3f5]">
                  {detail?.listing.title ?? detailSlug}
                </h3>
                {detail && (
                  <div className="font-mono text-[12px] text-[#8b93a1]">
                    {detail.listing.slug} · v{detail.listing.latestPublishedVersion} ·{" "}
                    {BADGE_LABEL[detail.listing.executionBadge]}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailSlug(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06]"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detail && (
              <div className="space-y-5 p-6">
                <p className="body-copy text-[13px] text-[#b4bac4]">{detail.listing.description}</p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailSlug(null);
                      onRunNetwork(detail.listing.slug);
                    }}
                    className="btn-primary"
                  >
                    <Play className="h-3.5 w-3.5" /> Run in Playground
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(detail.urls.manifest);
                      setCopiedManifest(true);
                      setTimeout(() => setCopiedManifest(false), 1500);
                    }}
                    data-tooltip="Copy manifest URL"
                    style={{ cursor: "copy" }}
                    className="btn-secondary"
                  >
                    {copiedManifest ? <Check className="h-3.5 w-3.5 text-[#5cd68d]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedManifest ? "Copied" : "Copy manifest URL"}
                  </button>
                </div>

                {(detail.pricingPlans.length > 0 || detail.listing.pricingMode === "subscription") && (
                  <div className="border-t border-white/[0.06] pt-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-[#b4bac4]">Pricing Plans</span>
                      {subNotice && <span className="text-[12px] text-[#8be0ad]">{subNotice}</span>}
                    </div>
                    {detail.pricingPlans.length === 0 ? (
                      <p className="rounded-lg bg-[#0e1013] px-3.5 py-2.5 text-[12px] text-[#8b93a1]">
                        No monthly subscription plan published yet. The creator can add one under My Agents → Pricing Plans.
                      </p>
                    ) : (
                    <div className="grid gap-2">
                      {detail.pricingPlans.slice(0, 1).map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-col justify-between gap-2.5 rounded-lg bg-[#0e1013] px-3.5 py-3 text-[12px]"
                          style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.06)" }}
                        >
                          <div>
                            <div className="font-medium text-[#f1f3f5]">{p.name}</div>
                            <div className="mt-0.5 font-mono text-[#8b93a1]">
                              {p.billingMode} ·{" "}
                              {p.basePriceMicrocredits === 0
                                ? "Free"
                                : `${formatCredits(p.basePriceMicrocredits)} MESH`}
                            </div>
                            {((p.per1kInputMicrocredits ?? 0) > 0 || (p.per1kOutputMicrocredits ?? 0) > 0) && (
                              <div className="mt-0.5 font-mono text-[#8b93a1]">
                                in {p.per1kInputMicrocredits ?? 0} / out {p.per1kOutputMicrocredits ?? 0} per 1k tok
                              </div>
                            )}
                            {p.monthlyAllowanceInvocations && (
                              <div className="mt-0.5 font-mono text-[#8b93a1]">
                                {p.monthlyAllowanceInvocations} runs / month
                              </div>
                            )}
                          </div>
                          {(p.billingMode === "monthly_subscription" || p.billingMode === "free") && (
                            user ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  setSubNotice(null);
                                  try {
                                    await api.subscribeNetwork(detail.listing.slug, p.id);
                                    setSubNotice(`Subscribed to ${p.name}! Manage under Usage & Billing.`);
                                  } catch (err) {
                                    setSubNotice(err instanceof Error ? err.message : "Subscription failed.");
                                  }
                                }}
                                className="btn-secondary min-h-[30px] w-full text-[12px]"
                              >
                                Subscribe
                              </button>
                            ) : (
                              <span className="text-[11.5px] text-[#8db3d1]">
                                Sign in to subscribe to this plan.
                              </span>
                            )
                          )}
                        </div>
                      ))}
                    </div>
                    )}
                  </div>
                )}

                {detail.listing.documentationMd && (
                  <div className="border-t border-white/[0.06] pt-4">
                    <div className="mb-2 text-[12px] font-medium text-[#b4bac4]">Documentation</div>
                    <pre className="whitespace-pre-wrap rounded-lg bg-[#0b0c0e] p-3.5 font-mono text-[12px] text-[#b4bac4]">
                      {detail.listing.documentationMd}
                    </pre>
                  </div>
                )}

                <div className="border-t border-white/[0.06] pt-4">
                  <div className="mb-2 text-[12px] font-medium text-[#b4bac4]">
                    Integration snippet (Browser WWAW / Hosted REST)
                  </div>
                  <pre className="overflow-x-auto rounded-lg bg-[#0b0c0e] p-3.5 font-mono text-[12px] text-[#b4bac4]">
{`// Browser-local WWAW load
import { loadWwawNetwork, executeNetwork } from "@agentmesh/browser-runtime";
const bundle = await loadWwawNetwork({
  manifestUrlOrOrigin: "${detail.urls.manifest}",
  networkName: "${detail.listing.slug}",
  onOriginConsent: async ({ origin }) => confirm("Allow " + origin + "?"),
});

// Hosted REST execution
curl -X POST ${(import.meta.env.VITE_HOSTED_RUNTIME_URL || (import.meta.env.DEV ? "http://127.0.0.1:4100" : window.location.origin)).replace(/\/+$/, "")}/v1/execute \\
  -H "Authorization: Bearer $AGENTMESH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"networkSlug":"${detail.listing.slug}","input":"Hello","modelTier":"primary"}'`}
                  </pre>
                </div>

                <div className="border-t border-white/[0.06] pt-4 space-y-3">
                  <div className="text-[12px] font-medium text-[#b4bac4]">
                    Reviews ({detail.reviews.length})
                  </div>
                  {user && (
                    <div className="space-y-2 rounded-lg bg-[#0e1013] p-3.5">
                      <div className="flex items-center gap-2">
                        <select
                          value={reviewRating}
                          onChange={(e) => setReviewRating(Number(e.target.value))}
                          className="field-input w-24"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} ★
                            </option>
                          ))}
                        </select>
                        <input
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share a concise review…"
                          className="field-input flex-1"
                        />
                        <button type="button" onClick={() => void submitReview()} className="btn-secondary">
                          Post
                        </button>
                      </div>
                      {reviewNotice && <div className="text-[12px] text-[#8b93a1]">{reviewNotice}</div>}
                    </div>
                  )}
                  <div className="space-y-2">
                    {detail.reviews.map((r) => (
                      <div key={r.id} className="rounded-lg bg-[#0e1013] px-3.5 py-2.5 text-[13px]">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-[#f1f3f5]">{r.authorName}</span>
                          <span className="text-[#d8a75c]">{r.rating} ★</span>
                        </div>
                        {r.comment && <p className="mt-1 text-[#b4bac4]">{r.comment}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>,
          document.body,
        )}
      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
    </section>
  );
}
