import { TICKER_NAMES, USERS, type UserId } from "@/lib/picks";
import { fmtPct, fmtUSD } from "@/lib/portfolio";
import type { HoldingRow } from "@/lib/types";

// Past this, "X needs +60%" isn't a plan; talk about the whole book instead.
const PLAUSIBLE_MOVE = 0.25;

export interface Rivalry {
  rival: UserId;
  headline: string;
  detail: string;
}

/**
 * The nearest overall opponent and what it would take to trade places. Ranks
 * by total value: everyone started with the same $100k, so dollars and return
 * agree here (unlike a single range).
 *
 * The stock it names is the player's largest position the rival does NOT also
 * hold — a move in a shared stock would lift both of them.
 */
export function computeRivalry(
  userId: UserId,
  totals: { id: UserId; value: number }[],
  holdings: HoldingRow[]
): Rivalry | null {
  const order = [...totals].sort((a, b) => b.value - a.value);
  const place = order.findIndex((t) => t.id === userId);
  const me = order[place];
  const leading = place === 0;
  const other = order[leading ? 1 : place - 1];
  if (!me || !other) return null;

  const gap = Math.abs(other.value - me.value);
  if (gap < 1) return null;
  const name = USERS[userId].name;
  const rival = USERS[other.id];
  const headline = leading
    ? `${name} leads ${rival.name} by ${fmtUSD(gap, 0)} overall`
    : `${name} is ${fmtUSD(gap, 0)} behind ${rival.name} overall`;

  const lever = holdings
    .filter((h) => !rival.tickers.includes(h.ticker) && h.currentValue > 0)
    .sort((a, b) => b.currentValue - a.currentValue)[0];
  const need = lever ? gap / lever.currentValue : Infinity;
  const sign = leading ? -1 : 1;
  const detail =
    lever && need <= PLAUSIBLE_MOVE
      ? `${TICKER_NAMES[lever.ticker] ?? lever.ticker} at ${fmtPct(sign * need, 1)} would ${
          leading ? "erase it" : "close it"
        }, if nothing else moved.`
      : `A ${fmtPct((sign * gap) / me.value, 1)} move across the whole portfolio would ${
          leading ? "erase it" : "close it"
        }.`;
  return { rival: other.id, headline, detail };
}
