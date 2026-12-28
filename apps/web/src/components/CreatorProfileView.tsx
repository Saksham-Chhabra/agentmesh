import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Play } from "lucide-react";
import { api, formatCredits } from "../api";

export function CreatorProfileView({
  handle,
  onBack,
  onRunNetwork,
}: {
  handle: string;
  onBack: () => void;
  onRunNetwork: (slug: string) => void;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.publicCreator>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    void api
      .publicCreator(handle)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Creator not found."));
  }, [handle]);

  return (
    <div className="animate-view-in space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-[13px] text-[#8b93a1] hover:text-[#f1f3f5]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover
      </button>

      {error ? (
        <div className="panel rounded-xl px-6 py-8 text-[13px] text-[#e8a3a3]">{error}</div>
      ) : !data ? (
        <div className="panel h-32 animate-pulse rounded-xl" />
      ) : (
        <>
          <header className="panel rounded-xl p-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-[22px] font-semibold text-[#f1f3f5]">@{data.creator.handle}</h1>
              {data.creator.isVerified && (
                <span className="font-mono text-[12px] text-[#5cd68d]">verified</span>
              )}
            </div>
            {data.creator.bio && (
              <p className="body-copy mt-2 max-w-[65ch] text-[14px] text-[#b4bac4]">{data.creator.bio}</p>
            )}
            {data.creator.websiteUrl && (
              <a
                href={data.creator.websiteUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 font-mono text-[12px] text-[#8db3d1] hover:underline"
              >
                {data.creator.websiteUrl}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </header>

          <section className="space-y-3">
            <h2 className="text-[15px] font-semibold text-[#f1f3f5]">
              Published Networks ({data.networks.length})
            </h2>
            <div className="panel overflow-hidden rounded-xl">
              {data.networks.length === 0 ? (
                <div className="px-5 py-6 text-[13px] text-[#8b93a1]">
                  No public networks published yet.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {data.networks.map((n) => (
                    <div key={n.slug} className="row-hover flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-medium text-[#f1f3f5]">{n.title}</span>
                          {n.latestPublishedVersion && (
                            <span className="font-mono text-[12px] text-[#8b93a1]">
                              v{n.latestPublishedVersion}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[13px] text-[#8b93a1]">{n.description}</p>
                        <div className="font-mono text-[12px] text-[#8b93a1]">
                          {n.pricingMode === "free_local"
                            ? "Free (BYOK)"
                            : `${formatCredits(n.priceMicrocredits)} MESH`}
                        </div>
                      </div>
                      <button type="button" onClick={() => onRunNetwork(n.slug)} className="btn-secondary">
                        <Play className="h-3.5 w-3.5" /> Run
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
