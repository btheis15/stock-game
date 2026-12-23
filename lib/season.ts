import { START_DATE } from "@/lib/picks";

// The game has no end date. What it has is a yearly checkpoint: every
// anniversary of game start, the Brian-vs-Kevin golf bet settles. That makes
// each year a "season". Feb 5 is always EST, so -05:00 is right every year.
const DAY_MS = 86_400_000;
const START_YEAR = Number(START_DATE.slice(0, 4));

function anniversary(year: number): number {
  return Date.parse(`${year}${START_DATE.slice(4)}T00:00:00-05:00`);
}

export interface Season {
  /** 1 on the first day of the game, counting calendar days. */
  day: number;
  /** 1 for the first year, 2 for the second… */
  number: number;
  daysLeft: number;
  /** 0–1 through the current season. */
  elapsed: number;
  start: number;
  end: number;
}

export function currentSeason(now: number): Season {
  let year = START_YEAR;
  while (anniversary(year + 1) <= now) year++;
  const start = anniversary(year);
  const end = anniversary(year + 1);
  return {
    day: Math.max(1, Math.floor((now - anniversary(START_YEAR)) / DAY_MS) + 1),
    number: year - START_YEAR + 1,
    daysLeft: Math.max(0, Math.ceil((end - now) / DAY_MS)),
    elapsed: Math.min(1, Math.max(0, (now - start) / (end - start))),
    start,
    end,
  };
}
