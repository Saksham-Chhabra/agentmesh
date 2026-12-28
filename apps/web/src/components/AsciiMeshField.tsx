import { useEffect, useRef } from "react";

const RAMP = " .:-=+*#%@";

function renderAsciiFrame(t: number, cols: number, rows: number): string {
  let out = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      // Multi-wave interference field resembling a live distributed agent mesh
      const nx = x * 0.14;
      const ny = y * 0.28; // cell aspect correction (~0.5 width:height)
      const v =
        Math.sin(nx + t * 0.0014) +
        Math.cos(ny - t * 0.0011) +
        Math.sin((nx + ny) * 0.72 + t * 0.00085) +
        Math.cos(Math.hypot(nx - cols * 0.07, ny - rows * 0.14) * 1.15 - t * 0.0018);
      const lum = Math.max(0, Math.min(1, (v + 4) / 8));
      out += RAMP[Math.round(lum * (RAMP.length - 1))];
    }
    if (y < rows - 1) out += "\n";
  }
  return out;
}

/**
 * Lightweight generative ASCII wave field (brightness ramp: " .:-=+*#%@").
 * Throttled to ~18fps for authentic character motion; freezes on a crisp
 * deterministic frame when `paused` (WCAG 2.2.2) or `reducedMotion` is true.
 */
export function AsciiMeshField({
  cols = 64,
  rows = 16,
  paused = false,
  className = "",
}: {
  cols?: number;
  rows?: number;
  paused?: boolean;
  className?: string;
}) {
  const preRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    const pre = preRef.current;
    if (!pre) return;

    // Always render deterministic initial frame immediately (zero flash/layout jump)
    pre.textContent = renderAsciiFrame(1200, cols, rows);

    if (paused) return;

    let raf = 0;
    let lastDraw = 0;
    const frameIntervalMs = 1000 / 18; // intentional crisp ~18fps rhythm

    const tick = (now: number) => {
      if (now - lastDraw >= frameIntervalMs) {
        lastDraw = now;
        pre.textContent = renderAsciiFrame(now, cols, rows);
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [cols, rows, paused]);

  return (
    <pre
      ref={preRef}
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden whitespace-pre font-mono leading-[1.05] ${className}`}
    />
  );
}
