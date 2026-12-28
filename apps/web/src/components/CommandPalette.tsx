import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

export interface PaletteCommand {
  id: string;
  label: string;
  hint?: string;
  group: string;
  action: () => void;
}

export function CommandPalette({
  open,
  commands,
  onClose,
}: {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [closing, setClosing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  const triggerClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 135);
  }, [closing, onClose]);

  useEffect(() => {
    if (open) {
      setClosing(false);
      setQuery("");
      setIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    activeBtnRef.current?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint?.toLowerCase().includes(q) ?? false),
    );
  }, [commands, query]);

  if (!open) return null;

  return (
    <div
      className={`${closing ? "animate-overlay-out" : "animate-overlay-in"} fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[14vh] backdrop-blur-[6px]`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) triggerClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className={`${closing ? "animate-modal-out" : "animate-modal-in"} panel w-full max-w-[520px] overflow-hidden rounded-xl bg-[#121418] shadow-2xl`}
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-4">
          <Search className="h-4 w-4 shrink-0 text-[#6d7584]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") triggerClose();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && filtered[index]) {
                const chosen = filtered[index]!;
                triggerClose();
                chosen.action();
              }
            }}
            placeholder="Jump to a view, network, or action…"
            className="h-12 w-full bg-transparent text-[14px] text-[#f1f3f5] placeholder:text-[#6d7584] focus:outline-none"
          />
          <kbd className="rounded bg-[#0b0c0e] px-1.5 py-0.5 font-mono text-[11px] text-[#8b93a1]">Esc</kbd>
        </div>

        <div className="max-h-[320px] overflow-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#8b93a1]">No matching commands.</div>
          ) : (
            filtered.map((cmd, idx) => (
              <button
                key={cmd.id}
                ref={idx === index ? activeBtnRef : null}
                type="button"
                onMouseEnter={() => setIndex(idx)}
                onClick={() => {
                  triggerClose();
                  cmd.action();
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-[13px] transition-[background-color,color,transform] duration-100 active:scale-[0.985] ${
                  idx === index ? "bg-[#1d2128] text-[#f1f3f5]" : "text-[#b4bac4]"
                }`}
              >
                <span>{cmd.label}</span>
                <span className="font-mono text-[12px] text-[#8b93a1]">{cmd.hint ?? cmd.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
