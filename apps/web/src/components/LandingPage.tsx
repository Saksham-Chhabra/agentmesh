import { useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  Globe,
  Layers,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type { HealthPayload } from "../api";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { CountUpNumber, HowItWorksInfographic, useInView } from "./AnimatedInfographic";
import { AsciiMeshField } from "./AsciiMeshField";

interface LandingPageProps {
  health: HealthPayload | null;
  manifest: Record<string, unknown> | null;
  isSignedIn: boolean;
  onLaunchStudio: () => void;
  onExploreMarketplace: () => void;
  onOpenPlayground: () => void;
  onSignIn: () => void;
}

const CODE_SNIPPETS = {
  browser: `import { loadWwawNetwork, executeNetwork } from "@agentmesh/browser-runtime";

const bundle = await loadWwawNetwork({
  manifestUrlOrOrigin: "https://your-site.example/.well-known/agent-manifest.json",
  networkName: "research-mesh",
  onOriginConsent: ({ origin }) => confirm(\`Allow contacting \${origin}?\`),
});

const result = await executeNetwork(bundle, {
  userInput: "Compare SQLite WAL vs Postgres for an edge queue.",
  router: {
    baseUrl: "https://api.deepseek.com",
    modelId: "deepseek-flash",
    apiKey: userKeyInMemory, // never leaves the visitor's browser
  },
});`,
  curl: `curl -X POST https://hosted.agentmesh.dev/v1/execute \\
  -H "Authorization: Bearer am_live_xxxxxxxxxxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "networkSlug": "research-mesh",
    "modelTier": "primary",
    "input": "Draft a concise incident summary."
  }'`,
  node: `// Server-side proxy route on YOUR website (keeps am_live_ key hidden)
app.post("/api/ask-agent", async (req, res) => {
  const upstream = await fetch("https://hosted.agentmesh.dev/v1/execute", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${process.env.AGENTMESH_API_KEY}\`,
    },
    body: JSON.stringify({
      networkSlug: "research-mesh",
      input: req.body.question,
      modelTier: "primary",
    }),
  });
  res.json(await upstream.json());
});`,
} as const;

const HERO_WORDS = ["ANYWHERE", "LOCALLY", "HOSTED", "SECURELY"] as const;

export function LandingPage({
  health,
  manifest,
  isSignedIn,
  onLaunchStudio,
  onExploreMarketplace,
  onOpenPlayground,
  onSignIn,
}: LandingPageProps) {
  const [heroTab, setHeroTab] = useState<"graph" | "manifest" | "trace">("graph");
  const [codeTab, setCodeTab] = useState<keyof typeof CODE_SNIPPETS>("browser");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [wordIdx, setWordIdx] = useState(0);
  const [typedLen, setTypedLen] = useState(0);
  const [motionPaused, setMotionPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const stopMotion = reducedMotion || motionPaused;
  const [mousePos, setMousePos] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 25,
    active: false,
  });
  const [cardTilt, setCardTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [pillPull, setPillPull] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const heroRef = useRef<HTMLElement | null>(null);
  const showcaseRef = useRef<HTMLDivElement | null>(null);
  const statsView = useInView(0.25);
  const bentoView = useInView(0.2);

  const manifestUrl = `${window.location.origin}/.well-known/agent-manifest.json`;
  const publishedCount = Array.isArray(manifest?.networks) ? manifest.networks.length : 0;

  // Kinetic cycling headline word (respects live reduced-motion + WCAG 2.2.2 pause toggle)
  useEffect(() => {
    if (stopMotion) return;
    const id = window.setInterval(() => {
      setWordIdx((i) => (i + 1) % HERO_WORDS.length);
    }, 2600);
    return () => window.clearInterval(id);
  }, [stopMotion]);

  // Typewriter reveal for live manifest endpoint URL on first load
  useEffect(() => {
    if (stopMotion) {
      setTypedLen(manifestUrl.length);
      return;
    }
    setTypedLen(0);
    let intervalId: number | undefined;
    const startDelay = window.setTimeout(() => {
      intervalId = window.setInterval(() => {
        setTypedLen((n) => {
          if (n >= manifestUrl.length) {
            if (intervalId !== undefined) window.clearInterval(intervalId);
            return n;
          }
          return n + 1;
        });
      }, 18);
    }, 450);
    return () => {
      window.clearTimeout(startDelay);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [manifestUrl, stopMotion]);

  function handleHeroPointerMove(e: React.PointerEvent<HTMLElement>) {
    const el = heroRef.current;
    if (!el || e.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    setMousePos({
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100,
      active: true,
    });
  }

  function handleShowcaseMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = showcaseRef.current;
    if (!el || e.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setCardTilt({ rx: -py * 4.5, ry: px * 4.5 });
  }

  async function copyText(val: string, kind: "url" | "code") {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === "url") {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1600);
      } else {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1600);
      }
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className={`min-h-screen overflow-x-clip bg-[#060708] text-[#f1f3f5] ${stopMotion ? "motion-paused" : ""}`}>
      {/* Subtle architectural grain overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.028]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Sticky Editorial Top Bar — 3-column grid locks brand mark dead-center on desktop */}
      <header className="animate-header-drop sticky top-0 z-40 border-b border-white/[0.08] bg-[#060708]/85 backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-[1260px] grid-cols-2 items-center gap-4 px-5 md:grid-cols-3 lg:px-8">
          <div className="hidden items-center gap-6 md:flex">
            <button
              type="button"
              onClick={onExploreMarketplace}
              className="chip-press text-[12px] font-medium uppercase tracking-[0.08em] text-[#b4bac4] transition-colors hover:text-[#f1f3f5]"
            >
              Marketplace
            </button>
            <a
              href="#architecture"
              className="chip-press text-[12px] font-medium uppercase tracking-[0.08em] text-[#b4bac4] transition-colors hover:text-[#f1f3f5]"
            >
              Architecture
            </a>
            <a
              href="#integrate"
              className="chip-press text-[12px] font-medium uppercase tracking-[0.08em] text-[#b4bac4] transition-colors hover:text-[#f1f3f5]"
            >
              Integrate
            </a>
          </div>

          <div className="flex items-center gap-2.5 md:justify-center">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect width="24" height="24" rx="6" fill="#171a20" />
              <path d="M12 6.8L7.2 15.8M12 6.8l4.8 9M8.5 16.5h7" stroke="#b4bac4" strokeWidth="1.25" strokeLinecap="round" />
              <circle cx="12" cy="6.5" r="2" fill="#e05a2b" />
              <circle cx="7" cy="16.5" r="1.9" fill="#f1f3f5" />
              <circle cx="17" cy="16.5" r="1.9" fill="#f1f3f5" />
            </svg>
            <span className="text-[16px] font-semibold tracking-[-0.02em] text-[#f1f3f5]">AgentMesh</span>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            {/* WCAG 2.2.2 Pause / Play control for auto-playing animations */}
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setMotionPaused((p) => !p)}
                className="chip-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.14] text-[#8b93a1] transition-colors hover:bg-white/[0.08] hover:text-[#f1f3f5]"
                data-tooltip={motionPaused ? "Resume animations" : "Pause animations"}
                data-tooltip-side="bottom"
                aria-label={motionPaused ? "Resume animations" : "Pause animations"}
                aria-pressed={motionPaused}
              >
                {motionPaused ? <Play className="h-3.5 w-3.5 translate-x-[0.5px]" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
            )}
            <span className="hidden items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#b4bac4] sm:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${health?.status === "ok" ? "bg-[#5cd68d]" : "bg-[#d8a75c]"}`} />
              {health?.status === "ok" ? "Online" : "Local"}
            </span>
            <button
              type="button"
              onClick={isSignedIn ? onExploreMarketplace : onSignIn}
              className="chip-press min-h-[36px] rounded-full border border-white/[0.18] px-4 text-[12px] font-medium text-[#f1f3f5] transition-colors hover:bg-white/[0.08]"
            >
              {isSignedIn ? "Open Console" : "Sign in"}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* HERO — Editorial Condensed Headline + Iconic Dual-Block Showcase */}
        <section
          ref={heroRef}
          onPointerMove={handleHeroPointerMove}
          onPointerLeave={() => setMousePos((p) => ({ ...p, active: false }))}
          className="relative mx-auto max-w-[1260px] px-5 pb-10 pt-6 lg:px-8 lg:pb-12 lg:pt-8"
        >
          {/* Ambient cursor-tracking spotlight (desktop mouse only) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-8 -top-6 bottom-0 transition-opacity duration-500"
            style={{
              opacity: mousePos.active ? 1 : 0.45,
              background: `radial-gradient(520px circle at ${mousePos.x}% ${mousePos.y}%, rgba(224,90,43,0.13), rgba(93,159,178,0.08) 38%, transparent 72%)`,
            }}
          />

          {/* Line 1 Headline — Masked Kinetic Typography */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-editorial flex flex-wrap items-center gap-x-4 gap-y-2 text-[clamp(2.8rem,6.6vw,5.8rem)] font-bold uppercase text-[#f1f3f5]">
              <span className="overflow-hidden py-1">
                <span className="animate-mask-up" style={{ animationDelay: "80ms" }}>
                  Publish
                </span>
              </span>
              {/* Signature 4-point terracotta spark with pop-spin entrance */}
              <span className="animate-star-pop inline-flex" style={{ animationDelay: "260ms" }}>
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  className="animate-spark-pulse h-[0.68em] w-[0.68em] shrink-0 text-[#e05a2b]"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M24 2C24 14 34 24 46 24C34 24 24 34 24 46C24 34 14 24 2 24C14 24 24 14 24 2Z"
                  />
                </svg>
              </span>
              <span className="overflow-hidden py-1">
                <span className="animate-mask-up" style={{ animationDelay: "180ms" }}>
                  Multi-Agent
                </span>
              </span>
            </h1>

            {/* Circular Cobalt Seal Badge */}
            <div
              className="animate-icon-pop relative hidden h-[74px] w-[74px] shrink-0 items-center justify-center rounded-full bg-[#2444f5] text-white shadow-lg lg:flex"
              style={{ animationDelay: "380ms" }}
            >
              <svg viewBox="0 0 100 100" className="animate-spin-slow absolute inset-0 h-full w-full">
                <defs>
                  <path id="sealPath" d="M 50,50 m -36,0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0" />
                </defs>
                <text fill="#ffffff" fontSize="9.5" fontWeight="600" letterSpacing="2.2">
                  <textPath href="#sealPath">WWAW MVP 0.3 • OPEN SPEC •</textPath>
                </text>
              </svg>
              <span className="font-mono text-[13px] font-bold">M</span>
            </div>
          </div>

          {/* Line 2: Magnetic Ochre Pill CTA + Kinetic Cycling Headline Word + Aligned Side Caption */}
          <div className="relative z-10 mt-2 flex flex-wrap items-center gap-4 lg:mt-3 lg:flex-nowrap lg:gap-5">
            <div
              className="animate-icon-pop shrink-0"
              style={{ animationDelay: "320ms" }}
              onPointerMove={(e) => {
                if (e.pointerType !== "mouse") return;
                const r = e.currentTarget.getBoundingClientRect();
                setPillPull({
                  x: (e.clientX - r.left - r.width / 2) * 0.22,
                  y: (e.clientY - r.top - r.height / 2) * 0.22,
                });
              }}
              onPointerLeave={() => setPillPull({ x: 0, y: 0 })}
            >
              <button
                type="button"
                onClick={onLaunchStudio}
                style={{ transform: stopMotion ? "none" : `translate(${pillPull.x}px, ${pillPull.y}px)` }}
                className="group inline-flex min-h-[60px] items-center gap-3 rounded-full bg-[#f4be2a] px-6 py-2.5 text-left text-[#0b0c0e] transition-transform duration-150 hover:shadow-[0_0_28px_rgba(244,190,42,0.32)] active:scale-[0.97] sm:min-h-[66px] sm:px-7"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#0b0c0e]/10 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5 group-hover:rotate-[-12deg] group-focus-visible:translate-x-0.5 group-focus-visible:translate-y-0.5">
                  <ArrowDownRight className="h-5 w-5" />
                </span>
                <span className="text-[13px] font-bold leading-tight uppercase tracking-[0.04em]">
                  Launch
                  <br />
                  Studio
                </span>
              </button>
            </div>

            <div className="font-editorial flex flex-wrap items-baseline gap-x-3.5 text-[clamp(2.55rem,5.7vw,5.25rem)] font-bold uppercase text-[#f1f3f5] lg:flex-nowrap">
              <span className="overflow-hidden py-1">
                <span className="animate-mask-up" style={{ animationDelay: "280ms" }}>
                  Networks
                </span>
              </span>
              {/* Zero-layout-shift grid cell: reserves widest word width permanently */}
              <span className="relative inline-grid overflow-hidden py-1 text-left text-[#f4be2a]">
                <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                  ANYWHERE
                </span>
                <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                  SECURELY
                </span>
                <span key={wordIdx} className="animate-word-cycle col-start-1 row-start-1">
                  {HERO_WORDS[wordIdx]}
                </span>
              </span>
            </div>

            <p
              className="animate-trace-line ml-auto hidden max-w-[188px] shrink-0 text-[11px] font-medium uppercase leading-relaxed tracking-[0.07em] text-[#b4bac4] xl:block"
              style={{ animationDelay: "460ms" }}
            >
              Portable Neuro SAN agents run free in browser or metered via hosted API.
            </p>
          </div>

          {/* Iconic Rounded Dual Color-Block Hero Showcase (with subtle 3D cursor tilt!) */}
          <div
            ref={showcaseRef}
            onPointerMove={handleShowcaseMove}
            onPointerLeave={() => setCardTilt({ rx: 0, ry: 0 })}
            className="animate-hero-showcase relative z-10 mt-6 [perspective:1400px] lg:mt-7"
            style={{ animationDelay: "360ms" }}
          >
            <div
              className="overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#0e1013] transition-transform duration-200 ease-out"
              style={{
                transform: stopMotion ? "none" : `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
              }}
            >
            <div className="grid min-h-[310px] lg:grid-cols-12">
              {/* Left Block: Muted Slate-Teal Panel (#5d9fb2) */}
              <div className="relative flex min-w-0 flex-col justify-between bg-[#5d9fb2] p-6 text-[#081218] sm:p-8 lg:col-span-5">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <span className="rounded-full bg-[#081218]/12 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.06em]">
                    Open Spec · CORS *
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(manifestUrl, "url")}
                    data-tooltip="Copy manifest URL"
                    style={{ cursor: "copy" }}
                    className="chip-press inline-flex items-center gap-1.5 rounded-full bg-[#081218] px-3 py-1.5 text-[11px] font-semibold text-[#f1f3f5] transition-opacity hover:opacity-90"
                  >
                    {copiedUrl ? (
                      <Check className="animate-check-pop h-3.5 w-3.5 text-[#5cd68d]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedUrl ? "Copied" : "Copy manifest"}
                  </button>
                </div>

                <div className="my-6 space-y-2.5">
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#051016]">
                    Live Discovery Endpoint
                  </div>
                  <div className="max-w-full overflow-x-auto whitespace-nowrap rounded-xl bg-[#081218]/12 p-3.5 font-mono text-[12px] font-semibold text-[#051016]">
                    {manifestUrl.slice(0, typedLen)}
                    {typedLen < manifestUrl.length && (
                      <span className="animate-cursor-blink ml-0.5 inline-block h-[1.1em] w-[7px] translate-y-[2px] bg-[#051016]" />
                    )}
                  </div>
                  <p className="text-[13px] font-medium leading-snug text-[#051016]/90">
                    {publishedCount} published public network{publishedCount === 1 ? "" : "s"} served with zero proprietary lock-in. Visitors bring their own LLM key.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onExploreMarketplace}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#081218] px-4 py-2 text-[12px] font-semibold text-[#f1f3f5] transition-transform active:scale-95"
                  >
                    Explore Marketplace <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPlayground}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#081218]/30 bg-white/20 px-4 py-2 text-[12px] font-semibold text-[#081218] hover:bg-white/30"
                  >
                    <Play className="h-3.5 w-3.5" /> Try Playground
                  </button>
                </div>
              </div>

              {/* Right Block: Burnt Terracotta Architectural Panel (#d9552b) */}
              <div className="relative flex min-w-0 flex-col justify-between overflow-hidden bg-[#d9552b] p-6 text-[#180804] sm:p-8 lg:col-span-7">
                {/* Crisp generative ASCII mesh wave field texture behind preview card */}
                <AsciiMeshField
                  cols={66}
                  rows={18}
                  paused={stopMotion}
                  className="absolute inset-0 text-[12px] tracking-[0.14em] text-[#180804]/30"
                />
                {/* Crisp architectural geometric planes */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 600 360"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                  preserveAspectRatio="none"
                >
                  <polygon points="330,0 600,0 600,360 190,360" fill="#180804" />
                  <line x1="250" y1="0" x2="540" y2="360" stroke="#f4be2a" strokeWidth="2" />
                  <line x1="120" y1="360" x2="430" y2="0" stroke="#f1f3f5" strokeWidth="1.2" />
                </svg>

                {/* Interactive Switcher Header */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex rounded-full bg-[#180804]/25 p-1 backdrop-blur-sm">
                    {(
                      [
                        ["graph", "Graph"],
                        ["manifest", "Manifest"],
                        ["trace", "Live Trace"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setHeroTab(key)}
                        className={`rounded-full px-3.5 py-1 text-[12px] font-semibold transition-colors ${
                          heroTab === key ? "bg-[#f1f3f5] text-[#08090b]" : "text-[#fff]/85 hover:text-white"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[#fff]/90">
                    front_man → tools
                  </span>
                </div>

                {/* Live Interactive Preview Body */}
                <div className="relative z-10 my-5 rounded-2xl border border-white/15 bg-[#0b0c0e]/92 p-5 text-[#f1f3f5] shadow-2xl backdrop-blur-md">
                  {heroTab === "graph" && (
                    <svg viewBox="0 0 560 164" className="h-[164px] w-full">
                      <defs>
                        <marker id="lp-arr" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                          <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="#f4be2a" />
                        </marker>
                        <marker id="lp-arr-peer" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                          <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="#8db3d1" />
                        </marker>
                      </defs>
                      <path
                        id="lp-path-1"
                        d="M280 54 C280 86, 94 68, 94 100"
                        fill="none"
                        stroke="#f4be2a"
                        strokeWidth="1.8"
                        strokeDasharray="6 6"
                        className="animate-dash-travel"
                        markerEnd="url(#lp-arr)"
                      />
                      <path
                        id="lp-path-2"
                        d="M280 54 L280 100"
                        fill="none"
                        stroke="#f4be2a"
                        strokeWidth="1.8"
                        strokeDasharray="6 6"
                        className="animate-dash-travel"
                        markerEnd="url(#lp-arr)"
                      />
                      <path
                        id="lp-path-3"
                        d="M280 54 C280 86, 466 68, 466 100"
                        fill="none"
                        stroke="#8db3d1"
                        strokeWidth="1.8"
                        strokeDasharray="5 5"
                        className="animate-dash-travel"
                        markerEnd="url(#lp-arr-peer)"
                      />
                      {/* Glowing traveling data packets along each delegation path (paused under reduced motion) */}
                      {!stopMotion && (
                        <>
                          <circle r="3.5" fill="#f4be2a">
                            <animateMotion dur="2.1s" repeatCount="indefinite">
                              <mpath href="#lp-path-1" />
                            </animateMotion>
                          </circle>
                          <circle r="3.5" fill="#f4be2a">
                            <animateMotion dur="1.7s" begin="0.5s" repeatCount="indefinite">
                              <mpath href="#lp-path-2" />
                            </animateMotion>
                          </circle>
                          <circle r="3.5" fill="#8db3d1">
                            <animateMotion dur="2.4s" begin="0.9s" repeatCount="indefinite">
                              <mpath href="#lp-path-3" />
                            </animateMotion>
                          </circle>
                        </>
                      )}

                      <g transform="translate(188, 10)">
                        <rect width="184" height="44" rx="10" fill="#171a20" stroke="#f1f3f5" strokeWidth="1.4" />
                        <text x="14" y="21" fill="#f1f3f5" fontSize="12" fontWeight="600" fontFamily="ui-monospace, monospace">coordinator</text>
                        <text x="14" y="35" fill="#8b93a1" fontSize="10">front_man · routes tasks</text>
                        <rect x="130" y="10" width="42" height="16" rx="4" fill="rgba(244,190,42,0.18)" />
                        <text x="151" y="21" textAnchor="middle" fill="#f4be2a" fontSize="9" fontWeight="700">ROOT</text>
                      </g>

                      <g transform="translate(12, 102)">
                        <rect width="164" height="50" rx="10" fill="#121418" stroke="rgba(255,255,255,0.22)" />
                        <text x="14" y="22" fill="#f1f3f5" fontSize="12" fontWeight="600" fontFamily="ui-monospace, monospace">researcher</text>
                        <text x="14" y="38" fill="#8b93a1" fontSize="10.5">mcp: docs_search</text>
                      </g>

                      <g transform="translate(198, 102)">
                        <rect width="164" height="50" rx="10" fill="#121418" stroke="rgba(255,255,255,0.22)" />
                        <text x="14" y="22" fill="#f1f3f5" fontSize="12" fontWeight="600" fontFamily="ui-monospace, monospace">writer</text>
                        <text x="14" y="38" fill="#8b93a1" fontSize="10.5">structured Markdown</text>
                      </g>

                      <g transform="translate(384, 102)">
                        <rect width="164" height="50" rx="10" fill="#121418" stroke="#8db3d1" strokeDasharray="4 3" />
                        <text x="14" y="22" fill="#b6d0e6" fontSize="12" fontWeight="600" fontFamily="ui-monospace, monospace">peer:weather</text>
                        <text x="14" y="38" fill="#8b93a1" fontSize="10.5">consent · sly_data off</text>
                      </g>
                    </svg>
                  )}

                  {heroTab === "manifest" && (
                    <pre className="h-[164px] overflow-auto font-mono text-[11.5px] leading-relaxed text-[#b4bac4]">
{`{
  "wwaw_profile": "mvp-0.3",
  "networks": [
    {
      "slug": "research-mesh",
      "version": "1.0.0",
      "front_agent": "coordinator",
      "execution_modes": ["browser_local", "hosted_authenticated"],
      "network_url": ".../networks/research-mesh/1.0.0/network.json"
    }
  ]
}`}
                    </pre>
                  )}

                  {heroTab === "trace" && (
                    <div className="h-[164px] space-y-2 overflow-auto font-mono text-[11.5px]">
                      {[
                        { cls: "text-[#5cd68d]", txt: "✓ manifest_loaded · research-mesh v1.0.0" },
                        { cls: "text-[#f1f3f5]", txt: "→ front_man invoked · router: deepseek-flash (caller wins)" },
                        { cls: "text-[#8db3d1]", txt: `↳ tool_call: researcher({"topic":"WWAW consent"})` },
                        { cls: "text-[#d8a75c]", txt: "↳ origin_consent: weather.example [APPROVED]" },
                        { cls: "text-[#e27d7d]", txt: "⊗ sly_data stripped before cross-origin fetch" },
                        { cls: "text-[#5cd68d]", txt: "✓ final_output rendered as Markdown · 0.0000 MESH (BYOK)" },
                      ].map((row, idx) => (
                        <div
                          key={row.txt}
                          className={`animate-trace-line ${row.cls}`}
                          style={{ animationDelay: `${idx * 110}ms` }}
                        >
                          {row.txt}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/90">
                  <span>Zero Key Leaks · Caller Router Wins</span>
                  <span className="font-mono">HOCON → JSON</span>
                </div>
              </div>
            </div>
            </div>
          </div>
        </section>

        {/* STARK MONOCHROME PROTOCOL STRIP */}
        <section className="border-y border-white/[0.08] py-7">
          <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 text-[15px] font-semibold uppercase tracking-[0.14em] text-[#8b93a1] lg:px-8">
            <span>WWAW MVP 0.3</span>
            <span>Neuro SAN</span>
            <span>MCP JSON-RPC</span>
            <span>DeepSeek &amp; OSS-120B</span>
            <span>Stripe Ledger</span>
          </div>
        </section>

        {/* BOLD EDITORIAL MANIFESTO WITH OVERSIZED COBALT ARROW */}
        <section className="relative mx-auto max-w-[1260px] px-5 py-24 text-center lg:px-8 lg:py-32">
          <ArrowDownRight
            aria-hidden="true"
            className="pointer-events-none absolute left-[18%] top-[18%] h-40 w-40 text-[#2444f5]/85 md:h-56 md:w-56"
            strokeWidth={2.4}
          />
          <div className="relative z-10 mx-auto max-w-[820px] space-y-5">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b93a1]">
              Why AgentMesh
            </div>
            <h2 className="text-[clamp(1.9rem,4vw,3.3rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[#f1f3f5]">
              We turn isolated prompts into portable multi-agent networks — discoverable, composable, and monetizable across any website.
            </h2>
          </div>
        </section>

        {/* SEQUENCED ANIMATED INFOGRAPHIC — 4-Step Flow with icon pops, counters & draw-on connectors */}
        <HowItWorksInfographic />

        {/* ARCHITECTURAL STATS SPLIT WITH CAPSULE WINDOW */}
        <section id="architecture" ref={statsView.ref} className="border-t border-white/[0.08] py-20 lg:py-24">
          <div className="mx-auto grid max-w-[1260px] items-center gap-12 px-5 lg:grid-cols-12 lg:px-8">
            {/* Capsule Visual Frame */}
            <div className="flex items-center justify-center lg:col-span-5">
              <div
                className={`relative flex h-[340px] w-[260px] flex-col items-center justify-between overflow-hidden rounded-full border border-white/[0.12] bg-[#182534] p-8 text-center transition-all duration-700 ${
                  statsView.inView ? "scale-100 opacity-100" : "scale-95 opacity-0"
                }`}
              >
                <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#8db3d1]">
                  Microcredits
                </span>
                <svg
                  width="72"
                  height="72"
                  viewBox="0 0 48 48"
                  className="animate-spark-pulse text-[#e05a2b]"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M24 2C24 14 34 24 46 24C34 24 24 34 24 46C24 34 14 24 2 24C14 24 24 14 24 2Z"
                  />
                </svg>
                <div className="space-y-1">
                  <div className="font-mono text-[18px] font-semibold text-[#f1f3f5]">
                    <CountUpNumber target={1_000_000} active={statsView.inView} delayMs={150} durationMs={900} />
                  </div>
                  <div className="text-[12px] text-[#b4bac4]">integer units per MESH · zero float drift</div>
                </div>
              </div>
            </div>

            {/* Oversized Editorial Stats */}
            <div className="space-y-8 lg:col-span-7">
              <h2 className="font-editorial text-[clamp(2.3rem,4.6vw,4.1rem)] font-bold uppercase leading-[0.98] text-[#f1f3f5]">
                Built for developers who ship real{" "}
                <span className="text-[#f4be2a]">agent infrastructure</span>
              </h2>
              <div className="grid grid-cols-2 gap-6 border-t border-white/[0.1] pt-7 sm:grid-cols-3">
                <div>
                  <div className="font-mono text-[clamp(2rem,3.4vw,3rem)] font-semibold tabular-nums text-[#f1f3f5]">
                    <CountUpNumber target={85} active={statsView.inView} delayMs={320} durationMs={650} />
                    <span className="text-[#e05a2b]">%</span>
                  </div>
                  <div className="mt-1 text-[12px] text-[#8b93a1]">Creator revenue kept per paid run</div>
                </div>
                <div>
                  <div className="font-mono text-[clamp(2rem,3.4vw,3rem)] font-semibold tabular-nums text-[#f1f3f5]">
                    <CountUpNumber target={0} active={statsView.inView} delayMs={620} durationMs={300} />
                  </div>
                  <div className="mt-1 text-[12px] text-[#8b93a1]">User API keys leaked to peers</div>
                </div>
                <div>
                  <div className="font-mono text-[clamp(2rem,3.4vw,3rem)] font-semibold tabular-nums text-[#f1f3f5]">
                    <CountUpNumber target={2} active={statsView.inView} delayMs={780} durationMs={420} />
                  </div>
                  <div className="mt-1 text-[12px] text-[#8b93a1]">Runtimes: Browser BYOK &amp; Hosted</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-COLUMN CAPABILITIES BENTO (Reference Signature Middle Highlight Card!) */}
        <section ref={bentoView.ref} className="mx-auto max-w-[1260px] px-5 pb-20 lg:px-8 lg:pb-28">
          <div className="mb-6 flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b93a1]">
              Capabilities
            </span>
            <button
              type="button"
              onClick={onExploreMarketplace}
              className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#b4bac4] hover:text-[#f1f3f5]"
            >
              View marketplace <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid border border-white/[0.12] md:grid-cols-3 md:divide-x md:divide-white/[0.12]">
            {/* Card 1: Obsidian */}
            <div
              className="flex flex-col justify-between gap-10 bg-[#0b0c0e] p-8 transition-all duration-500 hover:bg-[#101216]"
              style={{
                opacity: bentoView.inView ? 1 : 0,
                transform: bentoView.inView ? "translateY(0)" : "translateY(16px)",
                transitionDelay: "60ms",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-[#f1f3f5]">Browser BYOK Runtime</span>
                <Globe className="h-4 w-4 text-[#5cd68d]" />
              </div>
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-xl bg-[#f1f3f5] text-[#08090b] ${
                  bentoView.inView ? "animate-icon-pop" : "opacity-0"
                }`}
                style={{ animationDelay: "180ms" }}
              >
                <Cpu className="h-8 w-8" />
              </div>
              <p className="text-[13px] leading-relaxed text-[#8b93a1]">
                Public networks load via CORS and run straight in your visitor’s browser with their own API key. Platform cost: <span className="font-mono text-[#5cd68d]">$0</span>.
              </p>
            </div>

            {/* Card 2: Signature Highlighted Slate Block with Terracotta Accent */}
            <div
              className="flex flex-col justify-between gap-10 border-y border-white/[0.12] bg-[#1a2533] p-8 transition-all duration-500 md:border-y-0"
              style={{
                opacity: bentoView.inView ? 1 : 0,
                transform: bentoView.inView ? "translateY(0)" : "translateY(16px)",
                transitionDelay: "200ms",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-[#f1f3f5]">Visual Studio &amp; Peer Links</span>
                <ArrowRight className="h-4 w-4 text-[#f1f3f5]" />
              </div>
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-xl bg-[#e05a2b] text-[#fff] ${
                  bentoView.inView ? "animate-icon-pop" : "opacity-0"
                }`}
                style={{ animationDelay: "320ms" }}
              >
                <Layers className="h-8 w-8" />
              </div>
              <p className="text-[13px] leading-relaxed text-[#c6d0dc]">
                Drag-and-drop delegation graph, visual JSON Schema field builder, Neuro SAN HOCON compiler, and cross-origin <code className="font-mono text-[#f4be2a]">links.json</code>.
              </p>
            </div>

            {/* Card 3: Obsidian */}
            <div
              className="flex flex-col justify-between gap-10 bg-[#0b0c0e] p-8 transition-all duration-500 hover:bg-[#101216]"
              style={{
                opacity: bentoView.inView ? 1 : 0,
                transform: bentoView.inView ? "translateY(0)" : "translateY(16px)",
                transitionDelay: "340ms",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-[#f1f3f5]">Hosted Paid &amp; Security</span>
                <ShieldCheck className="h-4 w-4 text-[#d8a75c]" />
              </div>
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-xl bg-[#f1f3f5] text-[#08090b] ${
                  bentoView.inView ? "animate-icon-pop" : "opacity-0"
                }`}
                style={{ animationDelay: "460ms" }}
              >
                <Lock className="h-8 w-8" />
              </div>
              <p className="text-[13px] leading-relaxed text-[#8b93a1]">
                Hide proprietary prompts behind authenticated hosted runs, atomic Mesh Credits holds, monthly subscriptions, SSRF-checked MCP tools, and creator payouts.
              </p>
            </div>
          </div>
        </section>

        {/* INTEGRATION CODE TABS */}
        <section id="integrate" className="border-t border-white/[0.08] py-20">
          <div className="mx-auto max-w-[1260px] space-y-6 px-5 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b93a1]">
                  Integrate in minutes
                </div>
                <h2 className="mt-1.5 text-[28px] font-semibold tracking-[-0.02em] text-[#f1f3f5]">
                  One manifest URL. Any website.
                </h2>
              </div>
              <div className="inline-flex rounded-full border border-white/[0.12] bg-[#0e1013] p-1">
                {(
                  [
                    ["browser", "Browser JS"],
                    ["curl", "Hosted cURL"],
                    ["node", "Node Proxy"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCodeTab(key)}
                    className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                      codeTab === key ? "bg-[#f1f3f5] text-[#08090b]" : "text-[#8b93a1] hover:text-[#f1f3f5]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0c0e11]">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3">
                <span className="inline-flex items-center gap-2 font-mono text-[12px] text-[#8b93a1]">
                  <Terminal className="h-3.5 w-3.5" />
                  {codeTab === "browser" ? "wwaw-embed.ts" : codeTab === "curl" ? "execute.sh" : "proxy.ts"}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(CODE_SNIPPETS[codeTab], "code")}
                  data-tooltip="Copy snippet"
                  style={{ cursor: "copy" }}
                  className="chip-press inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2.5 py-1 text-[12px] font-medium text-[#f1f3f5] hover:bg-white/[0.12]"
                >
                  {copiedCode ? (
                    <Check className="animate-check-pop h-3.5 w-3.5 text-[#5cd68d]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedCode ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="overflow-x-auto p-5 font-mono text-[12.5px] leading-relaxed text-[#d9dde4]">
                <code>{CODE_SNIPPETS[codeTab]}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-[1260px] px-5 pb-20 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-[24px] border border-white/[0.12] bg-[#121418] p-8 lg:p-12">
            <div className="space-y-2">
              <h2 className="font-editorial text-[clamp(2rem,4vw,3.4rem)] font-bold uppercase text-[#f1f3f5]">
                Build networks that outlive your app.
              </h2>
              <p className="max-w-[52ch] text-[14px] text-[#8b93a1]">
                Create a free developer account, publish your first WWAW agent network, or test public networks live in the Playground.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onLaunchStudio}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#f4be2a] px-6 text-[13px] font-bold uppercase tracking-[0.04em] text-[#08090b] transition-transform hover:scale-[1.02]"
              >
                Launch Studio <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onExploreMarketplace}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/[0.18] px-6 text-[13px] font-medium text-[#f1f3f5] hover:bg-white/[0.08]"
              >
                Browse Marketplace
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-white/[0.08] py-8">
        <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-4 px-5 text-[12px] text-[#8b93a1] lg:px-8">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#5cd68d]" />
            <span>AgentMesh · Open Agentic Web Infrastructure</span>
          </div>
          <div className="flex flex-wrap gap-5 font-mono">
            <button type="button" onClick={onExploreMarketplace} className="hover:text-[#f1f3f5]">
              Discover
            </button>
            <button type="button" onClick={onOpenPlayground} className="hover:text-[#f1f3f5]">
              Playground
            </button>
            <a href="/.well-known/agent-manifest.json" target="_blank" rel="noreferrer" className="hover:text-[#f1f3f5]">
              Manifest
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
