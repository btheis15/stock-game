// The app's icon set: 24-unit grid, 2px round strokes, currentColor. Size with
// a class (defaults to w-4 h-4). Use these for UI chrome instead of emoji,
// which render in their own colors and style on every platform.
import type { ReactNode } from "react";

function icon(paths: ReactNode) {
  return function Icon({ className = "w-4 h-4" }: { className?: string }) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`shrink-0 ${className}`}
        aria-hidden
      >
        {paths}
      </svg>
    );
  };
}

export const VersusIcon = icon(<path d="M7 4L3 8l4 4M3 8h12M17 12l4 4-4 4M21 16H9" />);
export const ShareIcon = icon(
  <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
);
export const CrownIcon = icon(<path d="M4 18h16M4 14L3 6l5 4 4-6 4 6 5-4-1 8z" />);
export const FlagIcon = icon(<path d="M6 21V4M6 4l12 4-12 5" />);
export const MoreIcon = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const SlidersIcon = icon(<path d="M4 7h16M7 12h10M10 17h4" />);
export const SearchIcon = icon(
  <>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.5-4.5" />
  </>
);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" />);
export const ChevronRightIcon = icon(<path d="M9 6l6 6-6 6" />);
export const TrendUpIcon = icon(<path d="M3 17l6-6 4 4 8-8M15 7h6v6" />);
export const TrendDownIcon = icon(<path d="M3 7l6 6 4-4 8 8M15 17h6v-6" />);
export const ReboundIcon = icon(<path d="M3 5l6 13 5-7 7-6M16 4h5v5" />);
export const BellIcon = icon(
  <path d="M18 9a6 6 0 10-12 0c0 5-2 7-2 7h16s-2-2-2-7M10 20a2 2 0 004 0" />
);
