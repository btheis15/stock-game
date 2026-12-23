"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { haptic } from "@/lib/haptics";

interface Tab {
  href: string;
  label: string;
  match: (path: string) => boolean;
  icon: React.ReactNode;
}

const TABS: Tab[] = [
  {
    href: "/",
    label: "Compare",
    match: (p) => p === "/" || p.startsWith("/portfolio"),
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
        <path
          d="M3 17l5-6 4 5 4-7 5 9"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    href: "/stocks",
    label: "Stocks",
    match: (p) => p.startsWith("/stocks") || p.startsWith("/stock/"),
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
        <circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth="2" />
        <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: "/tee-times",
    label: "Tee Times",
    match: (p) => p.startsWith("/tee-times"),
    // Golf ball on a tee. Ball = circle with a few dimples; tee = "Y" stem
    // anchored at the bottom edge.
    icon: (
      <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
        <circle cx="12" cy="9" r="4.5" stroke="currentColor" strokeWidth="2" />
        <circle cx="10.5" cy="8" r="0.5" fill="currentColor" />
        <circle cx="13.5" cy="8" r="0.5" fill="currentColor" />
        <circle cx="12" cy="10.5" r="0.5" fill="currentColor" />
        <path
          d="M9 15l3 3 3-3M12 18v3"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      // Solid on purpose, same as the status-bar strip in app/layout.tsx: iOS
      // paints its own fade over the bottom edge when the bar is translucent,
      // and re-renders a backdrop blur visibly while the splash fades out.
      className="fixed bottom-0 left-0 right-0 z-50 bg-page border-t border-hairline-deep"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="max-w-md mx-auto flex items-center justify-around h-16">
        {TABS.map((t) => {
          const active = t.match(pathname);
          return (
            <Link
              key={t.href}
              href={t.href}
              prefetch
              aria-current={active ? "page" : undefined}
              onClick={(e) => {
                haptic("tick");
                // iOS convention: tapping the tab you're already on scrolls
                // it back to the top. (Tapping it from a drill-in under that
                // tab still navigates — that's the "pop to root" half.)
                if (pathname === t.href) {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className={clsx(
                "press relative flex flex-col items-center gap-1 transition-colors flex-1",
                active ? "text-ink" : "text-ink-faint"
              )}
            >
              {/* Keyed by active state so the pop keyframe replays on each
                  tab switch (a class swap alone wouldn't restart it). */}
              <span key={active ? "on" : "off"} className={clsx(active && "tab-icon-pop")}>
                {t.icon}
              </span>
              <span className="text-[11px] font-medium tracking-wide">{t.label}</span>
              <span
                aria-hidden
                className="absolute -bottom-1.5 w-1 h-1 rounded-full bg-gain transition-opacity"
                style={{ opacity: active ? 1 : 0, transitionDuration: "var(--dur-fade)" }}
              />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
