import { useEffect, useRef, useState } from "react";
import { Boxes, Coins, Globe, Radio, RotateCcw } from "lucide-react";

/** Observes when an element enters the viewport once (supports instant replay). */
export function useInView(threshold = 0.25) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          obs.disconnect();
        }
      },
      { threshold },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);

  return { ref, inView };
}

/** Eased count-up number using cubic ease-out, rounded before formatting, with tabular-nums. */
export function CountUpNumber({
  target,
  active,
  delayMs = 0,
  durationMs = 850,
  prefix = "",
  suffix = "",
  format = true,
}: {
  target: number;
  active: boolean;
  delayMs?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  format?: boolean;
}) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) {
      setValue(0);
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    let startTime = 0;
    const timer = window.setTimeout(() => {
      const tick = (now: number) => {
        if (!startTime) startTime = now;
        const p = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
        setValue(Math.round(target * eased));
        if (p < 1) raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [active, target, delayMs, durationMs]);

  const display = format ? new Intl.NumberFormat("en-US").format(value) : String(value);
  return (
    <span className="tabular-nums">
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

const STEPS = [
  {
    num: "01",
    title: "Author Network",
    statTarget: 100,
    statPrefix: "",
    statSuffix: "%",
    statLabel: "portable Neuro SAN JSON",
    caption: "Compose agents, schemas & MCP tools visually or in HOCON.",
    accent: "#5d9fb2",
    bgTint: "rgba(93, 159, 178, 0.08)",
    ringTint: "rgba(93, 159, 178, 0.28)",
    icon: Boxes,
  },
  {
    num: "02",
    title: "Publish Manifest",
    statTarget: 1,
    statPrefix: "",
    statSuffix: " URL",
    statLabel: "live CORS * endpoint",
    caption: "Freeze immutable semver versions; auto-served at /.well-known/.",
    accent: "#f4be2a",
    bgTint: "rgba(244, 190, 42, 0.07)",
    ringTint: "rgba(244, 190, 42, 0.26)",
    icon: Radio,
  },
  {
    num: "03",
    title: "Run Anywhere",
    statTarget: 0,
    statPrefix: "$",
    statSuffix: "",
    statLabel: "browser BYOK cost",
    caption: "Load cross-origin with consent, or run private via Hosted API.",
    accent: "#5cd68d",
    bgTint: "rgba(92, 214, 141, 0.07)",
    ringTint: "rgba(92, 214, 141, 0.26)",
    icon: Globe,
  },
  {
    num: "04",
    title: "Earn & Split",
    statTarget: 85,
    statPrefix: "",
    statSuffix: "%",
    statLabel: "kept per paid run",
    caption: "Atomic microcredit holds, subscriptions & automatic refunds.",
    accent: "#e05a2b",
    bgTint: "rgba(224, 90, 43, 0.08)",
    ringTint: "rgba(224, 90, 43, 0.28)",
    icon: Coins,
  },
] as const;

/**
 * Sequenced Animated Infographic following the animated-infographic hierarchy:
 * 1) Title settles first
 * 2) Per step: icon spring-pop → eased count-up number → calm caption settle
 * 3) Draw-on SVG connectors bridge steps sequentially
 * 4) Complete static frame holds still with a Replay trigger
 */
export function HowItWorksInfographic() {
  const { ref, inView } = useInView(0.2);
  const [replayKey, setReplayKey] = useState(0);

  return (
    <section
      ref={ref}
      id="how-it-works"
      className="border-t border-white/[0.08] bg-[#08090c] py-20 lg:py-24"
    >
      <div key={replayKey} className="mx-auto max-w-[1260px] px-5 lg:px-8">
        {/* Tier 1: Title / Central Insight */}
        <div
          className={`flex flex-wrap items-end justify-between gap-4 transition-all duration-500 ${
            inView ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
          }`}
        >
          <div className="space-y-2">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f4be2a]">
              Animated Flow · 4 Steps
            </div>
            <h2 className="font-editorial text-[clamp(2.2rem,4.2vw,3.6rem)] font-bold uppercase leading-[0.98] text-[#f1f3f5]">
              From idea to interoperable network
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setReplayKey((k) => k + 1)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/[0.14] px-3.5 text-[12px] font-medium text-[#b4bac4] transition-colors hover:bg-white/[0.06] hover:text-[#f1f3f5]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay sequence
          </button>
        </div>

        {/* Tier 2–5: Staggered Steps + Draw-On SVG Connectors */}
        <div className="relative mt-10 grid gap-5 lg:grid-cols-4 lg:gap-4">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            // Consistent staggered beat (~0.42s per sibling so one number counts at a time)
            const iconDelay = 200 + idx * 420;
            const numDelay = iconDelay + 140;
            const labelDelay = iconDelay + 280;
            const connDelay = iconDelay + 340;

            return (
              <div key={step.num} className="relative flex flex-col">
                <div
                  className="relative z-10 flex h-full flex-col justify-between rounded-2xl p-6 transition-all duration-500"
                  style={{
                    backgroundColor: step.bgTint,
                    boxShadow: `0 0 0 1px ${step.ringTint}`,
                    opacity: inView ? 1 : 0,
                    transform: inView ? "translateY(0)" : "translateY(14px)",
                    transitionDelay: `${iconDelay - 80}ms`,
                  }}
                >
                  {/* Step index + Icon spring-pop */}
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl text-[#08090b] ${
                        inView ? "animate-icon-pop" : "opacity-0"
                      }`}
                      style={{
                        backgroundColor: step.accent,
                        animationDelay: `${iconDelay}ms`,
                      }}
                    >
                      <Icon className="h-6 w-6" strokeWidth={2.2} />
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-[#8b93a1]">{step.num}</span>
                  </div>

                  {/* Key Number Counter */}
                  <div className="mt-7">
                    <div
                      className="font-mono text-[38px] font-semibold leading-none tracking-[-0.03em]"
                      style={{ color: step.accent }}
                    >
                      <CountUpNumber
                        target={step.statTarget}
                        active={inView}
                        delayMs={numDelay}
                        durationMs={520}
                        prefix={step.statPrefix}
                        suffix={step.statSuffix}
                      />
                    </div>
                    <div
                      className="mt-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#b4bac4] transition-opacity duration-300"
                      style={{ opacity: inView ? 1 : 0, transitionDelay: `${labelDelay}ms` }}
                    >
                      {step.statLabel}
                    </div>
                  </div>

                  {/* Title & Caption settle calmly underneath */}
                  <div
                    className="mt-5 border-t border-white/[0.08] pt-4 transition-opacity duration-300"
                    style={{ opacity: inView ? 1 : 0, transitionDelay: `${labelDelay}ms` }}
                  >
                    <div className="text-[15px] font-semibold text-[#f1f3f5]">{step.title}</div>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#b4bac4]">{step.caption}</p>
                  </div>
                </div>

                {/* Desktop draw-on SVG connector pointing to next step */}
                {idx < STEPS.length - 1 && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 28 24"
                    className="pointer-events-none absolute -right-[22px] top-1/2 z-20 hidden h-6 w-7 -translate-y-1/2 lg:block"
                  >
                    <path
                      d="M2 12 L22 12 M17 7 L23 12 L17 17"
                      fill="none"
                      stroke={step.accent}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={inView ? "animate-draw-connector" : "opacity-0"}
                      style={{ animationDelay: `${connDelay}ms` }}
                    />
                  </svg>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom mini flow legend bar (settles as final hold) */}
        <div
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0e1013] px-5 py-3 font-mono text-[12px] text-[#8b93a1] transition-opacity duration-500"
          style={{ opacity: inView ? 1 : 0, transitionDelay: "1850ms" }}
        >
          <span>
            <strong className="text-[#f1f3f5]">Single source of truth:</strong> Studio draft → immutable JSON artifact → browser or hosted execution
          </span>
          <span className="text-[#5cd68d]">● zero secret keys in manifests</span>
        </div>
      </div>
    </section>
  );
}
