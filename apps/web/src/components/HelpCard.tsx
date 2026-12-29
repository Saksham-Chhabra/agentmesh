import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { HelpCircle } from "lucide-react";
import { hoverCard } from "../lib/hover-intent.js";

export interface HelpCardProps {
  title: string;
  body: string;
  badge?: string;
  example?: string;
  label?: string;
  linkLabel?: string;
  onLinkClick?: () => void;
  className?: string;
}

/**
 * Accessible Help Card powered by `hover-intent`'s `hoverCard()` runtime:
 * - Portaled to `document.body` so `position: fixed` is ALWAYS viewport-relative
 *   (never displaced by `.animate-view-in` / `.animate-modal-in` transforms or overflow clipping).
 * - Positioned synchronously BEFORE `data-open` is set so it never flashes at (0, 0).
 * - Opens after pointer settles (intent + 320ms), stays open inside the safe triangle.
 * - Keyboard parity: opens on focus after 420ms, Tab enters links, Escape closes.
 * - Touch safe: click toggles cleanly on touch or quick inspection.
 */
export function HelpCard({
  title,
  body,
  badge,
  example,
  label,
  linkLabel,
  onLinkClick,
  className = "",
}: HelpCardProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const cardId = useId();

  useEffect(() => {
    const trigger = triggerRef.current;
    const card = cardRef.current;
    if (!trigger || !card) return;

    const place = () => {
      const r = trigger.getBoundingClientRect();
      const cardW = card.offsetWidth || 296;
      const cardH = card.offsetHeight || 150;
      const margin = 12;
      const gap = 8;

      let left = r.left + r.width / 2 - Math.min(28, cardW / 2);
      if (left + cardW > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - cardW - margin);
      }
      if (left < margin) left = margin;

      const fitsBelow = r.bottom + gap + cardH <= window.innerHeight - margin;
      const top = fitsBelow ? r.bottom + gap : Math.max(margin, r.top - gap - cardH);

      const ox = Math.max(12, Math.min(cardW - 12, r.left + r.width / 2 - left));
      const oy = fitsBelow ? 0 : cardH;

      card.style.left = `${Math.round(left)}px`;
      card.style.top = `${Math.round(top)}px`;
      card.style.transformOrigin = `${Math.round(ox)}px ${Math.round(oy)}px`;
    };

    const handle = hoverCard(trigger, card, {
      delay: 320,
      grace: 280,
      focusDelay: 420,
      show: () => {
        place();
        card.setAttribute("data-open", "");
      },
      hide: () => {
        card.removeAttribute("data-open");
      },
    });

    let rafId: number | null = null;
    const onScrollOrResize = () => {
      if (!(handle.open || card.hasAttribute("data-open")) || rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (handle.open || card.hasAttribute("data-open")) place();
      });
    };
    window.addEventListener("scroll", onScrollOrResize, { capture: true, passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      handle.destroy();
    };
  }, []);

  const toggleOnClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const trigger = triggerRef.current;
    const card = cardRef.current;
    if (!trigger || !card) return;
    if (card.hasAttribute("data-open")) {
      card.removeAttribute("data-open");
      trigger.setAttribute("aria-expanded", "false");
    } else {
      const r = trigger.getBoundingClientRect();
      const cardW = card.offsetWidth || 296;
      const cardH = card.offsetHeight || 150;
      const margin = 12;
      const gap = 8;
      let left = r.left + r.width / 2 - Math.min(28, cardW / 2);
      left = Math.max(margin, Math.min(left, window.innerWidth - cardW - margin));
      const fitsBelow = r.bottom + gap + cardH <= window.innerHeight - margin;
      const top = fitsBelow ? r.bottom + gap : Math.max(margin, r.top - gap - cardH);
      const ox = Math.max(12, Math.min(cardW - 12, r.left + r.width / 2 - left));
      const oy = fitsBelow ? 0 : cardH;
      card.style.left = `${Math.round(left)}px`;
      card.style.top = `${Math.round(top)}px`;
      card.style.transformOrigin = `${Math.round(ox)}px ${Math.round(oy)}px`;
      card.setAttribute("data-open", "");
      trigger.setAttribute("aria-expanded", "true");
    }
  };

  return (
    <span className={`inline-flex items-center align-middle ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        data-help-trigger=""
        aria-label={`Help: ${title}`}
        aria-controls={cardId}
        onClick={toggleOnClick}
        className="chip-press inline-flex items-center gap-1 rounded-full text-[#8b93a1] transition-colors hover:text-[#f1f3f5]"
        style={{ cursor: "help" }}
      >
        <HelpCircle className="h-3.5 w-3.5 shrink-0" />
        {label && (
          <span className="text-[12px] font-medium underline decoration-dotted underline-offset-2">
            {label}
          </span>
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <div
            ref={cardRef}
            id={cardId}
            role="region"
            aria-label={title}
            className="hi-panel fixed z-[900] w-[296px] p-4 text-left"
            style={{ top: "0px", left: "0px" }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-[13px] font-semibold leading-snug text-[#f1f3f5]">{title}</div>
              {badge && (
                <span className="shrink-0 rounded bg-[#1d2128] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-[#8db3d1]">
                  {badge}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#b4bac4]">{body}</p>
            {example && (
              <code className="mt-2.5 block overflow-x-auto rounded-md bg-[#0b0c0e] px-2.5 py-1.5 font-mono text-[11px] text-[#e7c489]">
                {example}
              </code>
            )}
            {linkLabel && onLinkClick && (
              <button
                type="button"
                onClick={() => {
                  cardRef.current?.removeAttribute("data-open");
                  onLinkClick();
                }}
                className="mt-2.5 text-[12px] font-medium text-[#8db3d1] hover:text-[#b6d0e6] hover:underline"
              >
                {linkLabel} →
              </button>
            )}
          </div>,
          document.body,
        )}
    </span>
  );
}
