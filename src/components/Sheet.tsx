"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { isWide } from "@/lib/wide";
import { CrossIcon } from "./icons";

/** Locks page scroll and listens for Escape while an overlay is open. */
function useOverlay(open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = prev;
    };
  }, [open]);
}

/**
 * A bottom sheet. Drag the handle (or the title) down to dismiss, tap the scrim, or press Escape.
 * On a wide screen it comes in from the left instead, with a close button in place of the handle.
 */
export default function Sheet({
  open,
  onClose,
  label,
  title,
  headerAction,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  title?: ReactNode;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useOverlay(open, onClose);

  useEffect(() => {
    const el = ref.current;
    const grab = el?.querySelector<HTMLElement>(".grabzone");
    if (!el || !grab) return;
    let y0 = 0, dy = 0, t0 = 0, on = false;
    const down = (e: PointerEvent) => {
      if (isWide() || (e.target as HTMLElement).closest("button")) return;
      on = true; y0 = e.clientY; dy = 0; t0 = Date.now();
      grab.setPointerCapture(e.pointerId);
      el.style.transition = "none";
    };
    const move = (e: PointerEvent) => {
      if (!on) return;
      dy = Math.max(0, e.clientY - y0);
      el.style.transform = `translateY(${dy}px)`;
    };
    const up = () => {
      if (!on) return;
      on = false;
      el.style.transition = "";
      el.style.transform = "";
      const v = dy / Math.max(1, Date.now() - t0);
      if (dy > 120 || (v > 0.5 && dy > 30)) onClose();
    };
    grab.addEventListener("pointerdown", down);
    grab.addEventListener("pointermove", move);
    grab.addEventListener("pointerup", up);
    grab.addEventListener("pointercancel", up);
    return () => {
      grab.removeEventListener("pointerdown", down);
      grab.removeEventListener("pointermove", move);
      grab.removeEventListener("pointerup", up);
      grab.removeEventListener("pointercancel", up);
    };
  }, [onClose]);

  return (
    <>
      <div className={`scrim${open ? " open" : ""}`} onClick={onClose} aria-hidden />
      <div ref={ref} className={`sheet${open ? " open" : ""}`} role="dialog" aria-modal="true" aria-label={label} aria-hidden={!open} inert={!open}>
        <div className="grabzone">
          <div className="grab" />
          {title && (
            <div className="sheethead">
              <h2>{title}</h2>
              {headerAction ?? (
                <button className="iconbtn wideonly" aria-label="Close" onClick={onClose}>
                  <CrossIcon size={20} />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="scroll">{children}</div>
        {footer && <div className="sheetfoot">{footer}</div>}
      </div>
    </>
  );
}

export interface SheetAction {
  label: string;
  destructive?: boolean;
  onSelect: () => void | Promise<void>;
}

/** A native-style action sheet: a short message, one or more actions, and Cancel. */
export function ActionSheet({
  open,
  title,
  message,
  actions,
  onClose,
}: {
  open: boolean;
  title?: string;
  message?: string;
  actions: SheetAction[];
  onClose: () => void;
}) {
  useOverlay(open, onClose);
  return (
    <>
      <div className={`scrim${open ? " open" : ""}`} onClick={onClose} aria-hidden />
      <div className={`asheet${open ? " open" : ""}`} role="alertdialog" aria-modal="true" aria-label={title} aria-hidden={!open} inert={!open}>
        <div className="agroup">
          {(title || message) && (
            <div className="ahead">
              {title && <b>{title}</b>}
              {message && <p>{message}</p>}
            </div>
          )}
          {actions.map((a) => (
            <button
              key={a.label}
              className={a.destructive ? "destructive" : ""}
              onClick={() => {
                onClose();
                void a.onSelect();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="agroup">
          <button className="cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}
