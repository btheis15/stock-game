"use client";

// The golf side bet — Brian vs Kevin only, not the whole group. Every year
// on the Feb 5 anniversary of game start, whichever of the two has the worse
// TOTAL return since Feb 5, 2026 (the running aggregate, not that year's
// return alone) buys a round of golf. It repeats every year the game runs,
// not just once at the far end — so this shows the countdown to the NEXT
// annual reckoning, not a single game-end date. Client component with a
// mounted guard so the day count can't cause a hydration mismatch across a
// midnight boundary (same pattern as RelativeTime).
import { useEffect, useState } from "react";
import { fmtPct } from "@/lib/portfolio";
import { USERS } from "@/lib/picks";
import { currentSeason } from "@/lib/season";

export function GolfCountdown({
  brianPct,
  kevinPct,
}: {
  brianPct?: number;
  kevinPct?: number;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  if (now == null) return null;

  const { start: cycleStart, end: nextCheckpoint, elapsed, daysLeft } = currentSeason(now);
  const checkpointLabel = new Date(nextCheckpoint).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const gap =
    brianPct != null && kevinPct != null ? brianPct - kevinPct : null;
  const onTheHook =
    gap == null || gap === 0 ? null : gap < 0 ? "brian" : "kevin";

  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between text-[11px] text-ink-faint">
        <span className="font-bold tracking-[0.12em] uppercase">The golf bet</span>
        <span className="tabular-nums">
          {daysLeft.toLocaleString()} days to the next reckoning
        </span>
      </div>
      <div className="mt-1.5 h-[3px] rounded-full bg-raised overflow-hidden">
        <div
          className="h-full rounded-full bg-gain"
          style={{ width: `${(elapsed * 100).toFixed(2)}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-ink-ghost tabular-nums">
        <span>{new Date(cycleStart).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
        <span>{checkpointLabel}</span>
      </div>
      <p className="mt-2 text-[13px] text-ink-faint leading-relaxed">
        Brian vs Kevin, just the two of them: every Feb 5, whoever's behind on
        total return since game start buys the round. It's the running score
        since Feb 5, 2026, not just that year — and it happens again the
        following Feb 5, and the one after that.
      </p>
      {brianPct != null && kevinPct != null && (
        <div className="mt-1.5 flex items-center gap-3 text-[13px] tabular-nums">
          <span style={{ color: USERS.brian.color }}>
            Brian {fmtPct(brianPct)}
          </span>
          <span className="text-ink-ghost">·</span>
          <span style={{ color: USERS.kevin.color }}>
            Kevin {fmtPct(kevinPct)}
          </span>
          {onTheHook && (
            <span className="text-ink-faint">
              — {USERS[onTheHook].name} is on the hook right now
            </span>
          )}
        </div>
      )}
    </div>
  );
}
