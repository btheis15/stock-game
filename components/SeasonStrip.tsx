"use client";

import { useEffect, useState } from "react";
import { currentSeason, type Season } from "@/lib/season";
import { FlagIcon } from "./Icons";

/**
 * Where the game stands on the calendar: day number, days until the yearly
 * golf bet settles, and a hairline of progress. Tapping jumps to the rules.
 * Height is reserved before mount so the client-only day count can't shift
 * the page or mismatch the server's clock.
 */
export function SeasonStrip({ onTheHook }: { onTheHook: string | null }) {
  const [season, setSeason] = useState<Season | null>(null);
  useEffect(() => setSeason(currentSeason(Date.now())), []);
  return (
    <a href="#game-rules" className="press block mx-4 mb-2 h-9">
      {season && (
        <>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted tabular-nums">
            <span className="font-semibold text-ink-2">Season {season.number}</span>
            <span>Day {season.day}</span>
            <span className="ml-auto flex items-center gap-1 text-ink-faint">
              <FlagIcon className="w-3 h-3" />
              {season.daysLeft} day{season.daysLeft === 1 ? "" : "s"} to the golf bet
              {onTheHook && `, ${onTheHook} buying`}
            </span>
          </div>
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
