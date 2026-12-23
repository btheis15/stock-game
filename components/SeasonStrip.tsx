"use client";

import { useEffect, useState } from "react";
import { golfQuip } from "@/lib/golf-quip";
import { currentSeason, type Season } from "@/lib/season";

/**
 * When this year of the game ends and who's buying the golf, over a hairline
 * of progress. Tapping jumps to the rules. Height is reserved before mount so
 * the client-only day count can't shift the page or mismatch the server's
 * clock.
 */
export function SeasonStrip({ brianPct, kevinPct }: { brianPct: number; kevinPct: number }) {
  const [season, setSeason] = useState<Season | null>(null);
  useEffect(() => setSeason(currentSeason(Date.now())), []);
  return (
    <a href="#game-rules" className="press block mx-4 mb-2 min-h-9">
      {season && (
        <>
          <p className="text-[13px] leading-5 text-ink-muted tabular-nums">
            <span className="font-semibold text-ink-2">
              Year {season.number} ends{" "}
              {season.daysLeft <= 1 ? "tomorrow" : `in ${season.daysLeft} days`}.
            </span>{" "}
            {golfQuip(brianPct, kevinPct, season.day, season.daysLeft)}
          </p>
          <div className="mt-1.5 h-[3px] rounded-full bg-raised overflow-hidden">
            <div
              className="h-full rounded-full bg-gain"
              style={{ width: `${(season.elapsed * 100).toFixed(1)}%` }}
            />
          </div>
        </>
      )}
    </a>
  );
}
