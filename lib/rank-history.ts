import type { PortfolioPoint, Range } from "@/lib/types";
import { filterRange, fmtDateShort, fmtPct, fmtPts } from "@/lib/portfolio";
import type { UserId } from "@/lib/picks";

/**
 * Who-led-when, computed from the players' daily portfolio series (every
 * player starts at the same $100k, so ranking by raw value == ranking by
 * return). Pure derivation — no storage; recomputed per load and memoized
 * by the caller. Powers the Lead Tape strip + Records card on Compare.
 */

export interface DayLeader {
  date: string;
  leaderId: UserId;
}

export interface Reign {
  id: UserId;
  days: number;
}

export interface RankHistory {
  /** One entry per trading day, in order. */
  days: DayLeader[];
  /** Total days led, per player who has ever led, descending. */
  totals: Reign[];
  /** Longest consecutive run of days at #1. */
  longestReign: Reign | null;
  /** The run that is still alive as of the latest trading day. */
  currentStreak: Reign | null;
}

export function computeRankHistory(
  series: Record<UserId, PortfolioPoint[]>
): RankHistory {
  const ids = Object.keys(series) as UserId[];
  const first = ids.length > 0 ? series[ids[0]] : [];
  const days: DayLeader[] = [];

  for (let i = 0; i < first.length; i++) {
    let leaderId: UserId | null = null;
    let best = -Infinity;
    for (const id of ids) {
      const v = series[id][i]?.value;
      if (v != null && v > best) {
        best = v;
        leaderId = id;
      }
    }
    if (leaderId != null) days.push({ date: first[i].date, leaderId });
  }

  const totalsMap = new Map<UserId, number>();
  let longestReign: Reign | null = null;
  let run: Reign | null = null;
  for (const d of days) {
    totalsMap.set(d.leaderId, (totalsMap.get(d.leaderId) ?? 0) + 1);
    if (run && run.id === d.leaderId) {
      run = { id: run.id, days: run.days + 1 };
    } else {
      run = { id: d.leaderId, days: 1 };
    }
    if (!longestReign || run.days > longestReign.days) longestReign = run;
  }

  const totals = [...totalsMap.entries()]
    .map(([id, count]) => ({ id, days: count }))
    .sort((a, b) => b.days - a.days);

  return { days, totals, longestReign, currentStreak: run };
}

/**
 * Range % change as of the previous session close, from a daily series.
 * "Previous close" = the last daily point dated strictly before `beforeDate`
 * (the live session's date), so an in-progress or just-finished session never
 * counts. 1D compares that close to the close before it; longer ranges slice
 * the series up to that close with the usual range window. Null when the
 * series is too short (e.g. a fund created today).
 */
export function pctAtPriorClose(
  daily: readonly PortfolioPoint[] | null | undefined,
  beforeDate: string,
  range: Range
): number | null {
  if (!daily || daily.length === 0) return null;
  let end = daily.length - 1;
  while (end >= 0 && beforeDate && daily[end].date >= beforeDate) end--;
  if (end < 0) return null;
  const last = daily[end].value;
  const start =
    range === "1D"
      ? daily[end - 1]?.value
      : filterRange(daily.slice(0, end + 1), range)[0]?.value;
  if (start == null || start === 0) return null;
  return (last - start) / start;
}

/**
 * Places gained since the previous close, per id (positive = moved up,
 * negative = dropped, 0 = unchanged). `current` is the live standings;
 * `prior` holds each id's range pct at the previous close. Ids missing from
 * `prior` are left out of the result (no chip), and ranking is among the ids
 * present in both so a brand-new entry can't shift everyone else.
 */
export function rankChangesSincePriorClose(
  current: readonly { id: string; pct: number }[],
  prior: ReadonlyMap<string, number>
): Map<string, number> {
  const shared = current.filter((e) => prior.has(e.id));
  const nowOrder = [...shared].sort((a, b) => b.pct - a.pct).map((e) => e.id);
  const thenOrder = [...shared]
    .sort((a, b) => prior.get(b.id)! - prior.get(a.id)!)
    .map((e) => e.id);
  const out = new Map<string, number>();
  for (const id of nowOrder) {
    out.set(id, thenOrder.indexOf(id) - nowOrder.indexOf(id));
  }
  return out;
}

export interface RankSample {
  date: string;
  /** Player ids in standings order, leader first. */
  order: UserId[];
}

/**
 * Overall standings sampled roughly evenly across the game, always including
 * the latest day. Sampled because rank flips daily between close players:
 * every day would draw as noise, ~24 points draw as a story.
 */
export function computeRankSamples(
  series: Record<UserId, PortfolioPoint[]>,
  maxPoints = 24
): RankSample[] {
  const ids = Object.keys(series) as UserId[];
  const n = Math.min(...ids.map((id) => series[id].length));
  // Day 0 is a five-way tie at $100k — start from the first real day.
  if (!Number.isFinite(n) || n < 3) return [];
  const count = Math.min(maxPoints, n - 1);
  return Array.from({ length: count }, (_, k) => {
    const i = 1 + Math.round((k * (n - 2)) / Math.max(1, count - 1));
    return {
      date: series[ids[0]][i].date,
      order: [...ids].sort((a, b) => series[b][i].value - series[a][i].value),
    };
  });
}

export interface PlayerRecord {
  kind: "reign" | "bestDay" | "comeback";
  title: string;
  holder: UserId;
  detail: string;
}

/**
 * Season records and who holds each. One holder per record, decided across
 * every player's daily series.
 *  - reign:    most trading days in a row in 1st
 *  - bestDay:  biggest single-day percentage gain
 *  - comeback: biggest climb back from a low that was below the starting
 *              $100k, in points of the starting stake
 */
export function computeRecords(
  series: Record<UserId, PortfolioPoint[]>
): PlayerRecord[] {
  const out: PlayerRecord[] = [];
  const { longestReign } = computeRankHistory(series);
  if (longestReign) {
    out.push({
      kind: "reign",
      title: "Longest reign",
      holder: longestReign.id,
      detail: `${longestReign.days} trading day${longestReign.days === 1 ? "" : "s"} in 1st`,
    });
  }

  let day = { id: "" as UserId, pct: 0, date: "" };
  let back = { id: "" as UserId, pts: 0 };
  for (const id of Object.keys(series) as UserId[]) {
    const pts = series[id];
    const start = pts[0]?.value ?? 0;
    if (start === 0) continue;
    let low = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const v = pts[i].value;
      if (i > 0) {
        const pct = v / pts[i - 1].value - 1;
        if (pct > day.pct) day = { id, pct, date: pts[i].date };
      }
      low = Math.min(low, v);
      if (low < start && (v - low) / start > back.pts) {
        back = { id, pts: (v - low) / start };
      }
    }
  }
  if (day.id) {
    out.push({
      kind: "bestDay",
      title: "Best day",
      holder: day.id,
      detail: `${fmtPct(day.pct)} on ${fmtDateShort(day.date)}`,
    });
  }
  if (back.id) {
    out.push({
      kind: "comeback",
      title: "Biggest comeback",
      holder: back.id,
      detail: `${fmtPts(back.pts)} off the low`,
    });
  }
  return out;
}
