import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface ContextMenuItem {
  id: string;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  danger?: boolean;
  dividerBefore?: boolean;
  disabled?: boolean;
  action: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

export function ContextMenu({
  menu,
  onClose,
}: {
  menu: ContextMenuState | null;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  const close = useCallback(() => {
    onClose();
  }, [onClose]);

  useLayoutEffect(() => {
    if (!menu) return;
    setActiveIdx(menu.items.findIndex((i) => !i.disabled));
    const el = menuRef.current;
    const width = el?.offsetWidth || 228;
    const height = el?.offsetHeight || menu.items.length * 36 + 16;
    const pad = 10;
    const left = Math.max(pad, Math.min(menu.x, window.innerWidth - width - pad));
    const top = Math.max(pad, Math.min(menu.y, window.innerHeight - height - pad));
    setPos({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;

    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) close();
    };
    const onScroll = () => close();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((cur) => {
          for (let step = 1; step <= menu.items.length; step++) {
            const next = (cur + step) % menu.items.length;
            if (!menu.items[next]?.disabled) return next;
          }
          return cur;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((cur) => {
          for (let step = 1; step <= menu.items.length; step++) {
            const next = (cur - step + menu.items.length) % menu.items.length;
            if (!menu.items[next]?.disabled) return next;
          }
          return cur;
        });
      } else if (e.key === "Enter") {
        e.preventDefault();
        const item = menu.items[activeIdx];
        if (item && !item.disabled) {
          close();
          item.action();
        }
      }
    };

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu, close, activeIdx]);

  if (!menu || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      className="animate-modal-in fixed z-[1000] min-w-[216px] overflow-hidden rounded-xl bg-[#14171c] p-1.5 shadow-2xl"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        boxShadow:
          "0 0 0 1px rgba(255,255,255,0.12), 0 8px 20px rgba(0,0,0,0.48), 0 20px 44px -10px rgba(0,0,0,0.7)",
        transformOrigin: "top left",
      }}
    >
      {menu.items.map((item, idx) => (
        <div key={item.id}>
          {item.dividerBefore && <div className="my-1 border-t border-white/[0.07]" />}
          <button
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onMouseEnter={() => setActiveIdx(idx)}
            onClick={() => {
              if (item.disabled) return;
              close();
              item.action();
            }}
            className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors duration-100 ${
              item.disabled
                ? "text-[#6d7584]"
                : item.danger
                  ? idx === activeIdx
                    ? "bg-[#e27d7d]/15 text-[#f0a5a5]"
                    : "text-[#e8a3a3]"
                  : idx === activeIdx
                    ? "bg-[#1f242d] text-[#f1f3f5]"
                    : "text-[#d4d8de]"
            }`}
          >
            <span className="flex items-center gap-2">
              {item.icon && <span className="opacity-80">{item.icon}</span>}
              <span>{item.label}</span>
            </span>
            {item.hint && <span className="font-mono text-[11px] text-[#8b93a1]">{item.hint}</span>}
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
