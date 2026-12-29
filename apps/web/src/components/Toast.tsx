import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastItem {
  id: string;
  tone: "ok" | "error" | "info";
  message: string;
}

const TOAST_MS = 3800;

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-[360px] flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((t) => (
        <ToastRow key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastRow({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: string) => void }) {
  const [exiting, setExiting] = useState(false);
  const [paused, setPaused] = useState(false);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const triggerExit = useCallback(() => {
    if (exiting) return;
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => onDismiss(toast.id), 155);
  }, [exiting, onDismiss, toast.id]);

  useEffect(() => {
    if (paused || exiting) return;
    const timer = window.setTimeout(triggerExit, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [paused, exiting, triggerExit]);

  const accent =
    toast.tone === "error" ? "#e27d7d" : toast.tone === "ok" ? "#5cd68d" : "#8db3d1";

  return (
    <div
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`${exiting ? "animate-toast-out" : "animate-toast-in"} pointer-events-auto relative overflow-hidden rounded-xl bg-[#16191f] px-3.5 py-3 text-[13px] text-[#f1f3f5] shadow-2xl`}
      style={{
        boxShadow:
          toast.tone === "error"
            ? "0 0 0 1px rgba(226,125,125,0.35), 0 12px 32px rgba(0,0,0,0.45)"
            : toast.tone === "ok"
              ? "0 0 0 1px rgba(92,214,141,0.3), 0 12px 32px rgba(0,0,0,0.45)"
              : "0 0 0 1px rgba(141,179,209,0.28), 0 12px 32px rgba(0,0,0,0.45)",
      }}
    >
      <div className="flex items-start gap-2.5">
        {toast.tone === "error" ? (
          <AlertCircle className="animate-check-pop mt-0.5 h-4 w-4 shrink-0 text-[#e27d7d]" />
        ) : toast.tone === "ok" ? (
          <CheckCircle2 className="animate-check-pop mt-0.5 h-4 w-4 shrink-0 text-[#5cd68d]" />
        ) : (
          <Info className="animate-check-pop mt-0.5 h-4 w-4 shrink-0 text-[#8db3d1]" />
        )}
        <span className="flex-1 leading-snug text-[#d4d8de]">{toast.message}</span>
        <button
          type="button"
          onClick={triggerExit}
          className="chip-press inline-flex h-6 w-6 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#f1f3f5]"
          aria-label="Dismiss notification"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {/* GPU-composited scaleX auto-dismiss progress bar (pauses cleanly on hover) */}
      <div
        aria-hidden="true"
        className="animate-toast-progress absolute bottom-0 left-0 right-0 h-[2px] opacity-65"
        style={{
          backgroundColor: accent,
          animationDuration: `${TOAST_MS}ms`,
          animationPlayState: paused || exiting ? "paused" : "running",
        }}
      />
    </div>
  );
}
