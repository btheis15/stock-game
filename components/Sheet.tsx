"use client";

// Reusable iOS-style bottom sheet — CSS-only (no JS animation library), so it
// runs on older mobile browsers and matches the motion approach used in the
// other house apps.
//
// This is the standard "card that fills part of the screen" presentation: it
// slides up from the bottom edge with a grab handle and dims the content
// behind it. On desktop (sm+) it centers as a normal modal card. Dismiss by
// swiping it down, tapping the backdrop, the Done button, or Escape — the panel slides back
// down before unmounting (the "closing-state exit" pattern).
//
// Why a primitive: the app had four hand-copied modal shells that popped in
// with zero motion. <Sheet> unifies the slide animation, safe-area handling,
// body-scroll lock, Escape-to-close, and the dialog a11y in one place. Callers
// just toggle `open`.
//
// Rendered through a portal to <body> so it's immune to any CSS transform on
// an ancestor (e.g. the route-transition wrapper) — a transformed ancestor
// would otherwise re-root `position: fixed` and misplace the overlay.
//
// Motion is defined in globals.css (.sheet-backdrop / .sheet-panel + the
// is-closing variants) and honors prefers-reduced-motion via the global guard.

import {
  useEffect,
  useRef,
  useState,
  type AnimationEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  doneLabel = "Done",
  full = false,
  header,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Sheet heading. Also used as the dialog's accessible name. */
  title?: string;
  /** Small uppercase kicker above the title (e.g. "Filter"). */
  eyebrow?: string;
  /** Label for the top-right dismiss button. */
  doneLabel?: string;
  /** Full-height sheet (forms/wizards). Default is a content-height card. */
  full?: boolean;
  /** Custom header node. Overrides the default eyebrow/title/Done header
   *  (it must include its own dismiss affordance + bottom border). */
  header?: ReactNode;
  /** Pinned action bar rendered below the scroll area (Back/Next/Save rows
   *  for form sheets). It should bring its own top border + padding; the
   *  panel already handles the bottom safe-area inset. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  // `render` keeps the sheet in the DOM through its slide-down exit; `closing`
  // swaps in the exit animation. We unmount only once that animation ends.
  const [render, setRender] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (open) {
      setRender(true);
      setClosing(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open && render) setClosing(true);
  }, [open, render]);

  // Lock body scroll + Escape-to-close + focus while the sheet is present.
  useEffect(() => {
    if (!render) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // Focus the panel for keyboard users — but only if focus isn't already
    // inside it. Form sheets autoFocus their first input on mount, and that
    // focus must survive (this effect runs after the child's autoFocus).
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [render, onClose]);

  // Swipe down to close. Native listeners because React's touchmove is passive
  // and this has to preventDefault, or iOS starts a rubber-band scroll and
  // takes the gesture. The drag writes --drag-y straight to the element.
  useEffect(() => {
    const panel = panelRef.current;
    if (!render || !panel) return;
    let start: { x: number; y: number; t: number } | null = null;
    let dragging = false;
    let dy = 0;

    const onStart = (e: TouchEvent) => {
      start = null;
      const target = e.target as Element;
      if (e.touches.length !== 1 || target.closest("svg[role=img], input, textarea, [data-no-drag]"))
        return;
      // Anything scrolled down between the finger and the panel keeps the
      // gesture as a normal scroll.
      for (let el: Element | null = target; el && el !== panel; el = el.parentElement)
        if (el.scrollTop > 0) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
      dragging = false;
      dy = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      dy = e.touches[0].clientY - start.y;
      if (!dragging) {
        // Decide on the first move: iOS won't give the gesture back later.
        if (dy <= 0 || dy < Math.abs(e.touches[0].clientX - start.x)) {
          start = null;
          return;
        }
        dragging = true;
        panel.style.transition = "none";
      }
      e.preventDefault();
      panel.style.setProperty("--drag-y", `${Math.max(0, dy)}px`);
    };
    const onEnd = (e: TouchEvent) => {
      if (!start || !dragging) return;
      const speed = dy / Math.max(1, e.timeStamp - start.t);
      start = null;
      dragging = false;
      panel.style.transition = "";
      if (e.type === "touchend" && (dy > 120 || (dy > 24 && speed > 0.5))) onClose();
      else panel.style.setProperty("--drag-y", "0px");
    };
    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", onEnd);
    return () => {
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onEnd);
    };
  }, [render, mounted, onClose]);

  // Fires for both the enter and exit animations; only the exit unmounts.
  // Guard on currentTarget so a child's animationend can't trigger it.
  function handleAnimationEnd(e: AnimationEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (closing) {
      setRender(false);
      setClosing(false);
    }
  }

  if (!mounted || !render) return null;

  return createPortal(
    <div
      // Backdrop. z-[100] clears the global TabBar (z-50), matching the
      // existing modals.
      className={
        "sheet-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" +
        (closing ? " is-closing" : "")
      }
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={
          "sheet-panel relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-solid border border-hairline flex flex-col overflow-hidden outline-none " +
          (full ? "h-[100dvh] sm:h-auto sm:max-h-[90dvh]" : "max-h-[90dvh]") +
          (closing ? " is-closing" : "")
        }
        style={{
          paddingBottom: "env(safe-area-inset-bottom)",
          // A full sheet spans 100dvh on mobile, so its top edge sits under
          // the iOS status bar / notch — pad it out of the way. Zero in
          // regular browsers and for the bottom-anchored partial detent.
          ...(full ? { paddingTop: "var(--safe-top)" } : null),
        }}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={handleAnimationEnd}
      >
        {/* Grab handle — signals a dismissible sheet on mobile. */}
        <div className="shrink-0">
          <div className="sm:hidden flex justify-center pt-2.5 pb-1">
            <span className="w-9 h-1 rounded-full bg-strong" />
          </div>
          {header}
          {!header && (title || eyebrow) && (
            <header className="flex items-start justify-between px-5 pt-3 pb-4 sm:pt-5 border-b border-hairline">
              <div>
                {eyebrow && (
                  <div className="text-[11px] font-bold tracking-[0.16em] uppercase text-ink-faint">
                    {eyebrow}
                  </div>
                )}
                {title && (
                  <h2 className="text-[17px] font-semibold text-ink mt-0.5">
                    {title}
                  </h2>
                )}
              </div>
              <button
                type="button"
                className="press -mr-1 text-ink-faint hover:text-ink-3 text-[15px] px-2 py-1"
                onClick={onClose}
                aria-label="Close"
              >
                {doneLabel}
              </button>
            </header>
          )}
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-3">
          {children}
        </div>

        {footer && <div className="shrink-0">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
