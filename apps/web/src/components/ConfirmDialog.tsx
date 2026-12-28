import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [closing, setClosing] = useState(false);

  const triggerCancel = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onCancel();
    }, 135);
  }, [closing, onCancel]);

  const triggerConfirm = useCallback(() => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onConfirm();
    }, 135);
  }, [closing, onConfirm]);

  useEffect(() => {
    if (!open) {
      setClosing(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") triggerCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, triggerCancel]);

  if (!open) return null;

  return (
    <div
      className={`${closing ? "animate-overlay-out" : "animate-overlay-in"} fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[6px]`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) triggerCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className={`${closing ? "animate-modal-out" : "animate-modal-in"} panel w-full max-w-[410px] rounded-xl bg-[#121418] shadow-2xl`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <h2 id="confirm-dialog-title" className="text-[15px] font-semibold text-[#f1f3f5]">
            {title}
          </h2>
          <button
            type="button"
            onClick={triggerCancel}
            className="chip-press inline-flex h-8 w-8 items-center justify-center rounded-md text-[#8b93a1] hover:bg-white/[0.06] hover:text-[#f1f3f5]"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <p className="body-copy text-[13px] text-[#b4bac4]">{description}</p>
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={triggerCancel} className="btn-secondary">
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={triggerConfirm}
              className={
                tone === "danger"
                  ? "chip-press inline-flex min-h-[36px] items-center justify-center rounded-lg px-4 text-[13px] font-medium text-[#fff] hover:brightness-110"
                  : "btn-primary"
              }
              style={
                tone === "danger"
                  ? { backgroundColor: "#b84444", boxShadow: "0 0 0 1px rgba(226,125,125,0.4)" }
                  : undefined
              }
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
