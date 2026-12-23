"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatedRow } from "./AnimatedList";
import clsx from "clsx";
import { fmtPct, fmtUSD, intradayTickerSeries, latestPrice } from "@/lib/portfolio";
import { haptic } from "@/lib/haptics";
import { TICKER_OWNERS, USER_LIST, USERS, type UserId } from "@/lib/picks";
import type { TickerSeries } from "@/lib/types";
import { spinoffRowSuffix } from "./SpinoffNote";
import { Sparkline } from "./Sparkline";
import { TickerBadge } from "./TickerBadge";
import { Segmented } from "./Segmented";
import { CloseIcon, SearchIcon } from "./Icons";

interface Props {
  series: TickerSeries[];
  intradayDate: string;
}

type Filter = "all" | UserId;
type Period = "today" | "all";
type Sort = "gainers" | "losers" | "name";

const PERIODS = [
  { value: "today", label: "Today" },
  { value: "all", label: "All time" },
] as const;
const SORTS: { value: Sort; label: string }[] = [
  { value: "gainers", label: "Top gainers" },
  { value: "losers", label: "Top losers" },
  { value: "name", label: "A to Z" },
];

export function StocksListView({ series, intradayDate }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [period, setPeriod] = useState<Period>("today");
  const [sort, setSort] = useState<Sort>("gainers");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return series
      .filter((s) => filter === "all" || TICKER_OWNERS[s.ticker]?.includes(filter))
      .filter(
        (s) =>
          q === "" || s.ticker.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
      )
      .map((s) => {
        const day = intradayTickerSeries(s, intradayDate);
        const last = latestPrice(s);
        const base = period === "today" ? day.previousClose : s.startClose;
        return {
          ticker: s.ticker,
          name: s.name,
          last,
          pct: base === 0 ? 0 : (last - base) / base,
          owners: TICKER_OWNERS[s.ticker] ?? [],
          // The line covers the same stretch as the number beside it, so the
          // two always agree on color.
          spark:
            period === "today"
              ? [day.previousClose, ...day.points.map((p) => p.value)]
              : thin([...s.closes.map((c) => c.close), last]),
        };
      })
      .sort((a, b) =>
        sort === "name"
          ? a.ticker.localeCompare(b.ticker)
          : sort === "gainers"
            ? b.pct - a.pct
            : a.pct - b.pct
      );
  }, [series, intradayDate, filter, period, sort, query]);

  return (
    <div className="pb-24">
      <div className="px-4 pt-2 pb-3 flex items-center justify-between gap-3">
        <h1 className="text-[22px] leading-tight font-semibold text-ink">Stocks</h1>
        <Segmented label="Show change for" options={PERIODS} value={period} onChange={setPeriod} />
      </div>

      <div className="px-4 mb-3">
        <label className="flex items-center gap-2 h-11 px-3 rounded-xl bg-raised text-ink-muted">
          <SearchIcon />
          {/* 16px+: anything smaller makes iOS zoom the page on focus. */}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or symbol"
            aria-label="Search stocks"
            autoCorrect="off"
            spellCheck={false}
            className="flex-1 min-w-0 bg-transparent outline-none text-[17px] text-ink [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="press p-2 -mr-2"
            >
              <CloseIcon />
            </button>
          )}
        </label>
      </div>

      <div className="flex gap-2 mb-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <Chip active={filter === "all"} onClick={() => setFilter("all")}>
          All
        </Chip>
        {USER_LIST.map((u) => (
          <Chip
            key={u.id}
            active={filter === u.id}
            onClick={() => setFilter(u.id)}
            color={u.color}
          >
            {u.name}
          </Chip>
        ))}
      </div>

      <div className="px-4 mb-2 flex items-center justify-between text-[13px] text-ink-faint">
        <span className="tabular-nums">
          {rows.length} stock{rows.length === 1 ? "" : "s"}
        </span>
        <button
          type="button"
          onClick={() => {
            haptic("tick");
            setSort((s) => SORTS[(SORTS.findIndex((o) => o.value === s) + 1) % SORTS.length].value);
          }}
          className="press py-1.5 -my-1.5 font-semibold text-ink-muted"
        >
          Sort: {SORTS.find((o) => o.value === sort)!.label}
        </button>
      </div>

      <div className="px-4">
        {rows.length === 0 ? (
          <div className="rounded-2xl bg-card border border-hairline px-4 py-8 text-center text-[15px] text-ink-muted">
            {query ? `Nothing matches “${query}”.` : "No stocks here yet."}
          </div>
        ) : (
          <div className="rounded-2xl bg-card border border-hairline divide-y divide-hairline overflow-hidden stagger-in">
            {rows.map((r) => {
              const color = r.pct >= 0 ? "var(--gain)" : "var(--loss)";
              return (
                <AnimatedRow key={r.ticker}>
                  <Link
                    href={`/stock/${r.ticker}`}
                    prefetch
                    className="press flex items-center gap-3 px-4 py-3 active:bg-pressed"
                  >
                    <TickerBadge ticker={r.ticker} owners={r.owners} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-semibold text-ink truncate">{r.name}</div>
                      <div className="text-[13px] text-ink-faint truncate">
                        {r.owners.length > 0
                          ? r.owners.map((id) => USERS[id].name).join(", ")
                          : "In a fund"}
                        {spinoffRowSuffix(r.ticker) && (
                          <span style={{ color: "#F5A623" }}> · {spinoffRowSuffix(r.ticker)}</span>
                        )}
                      </div>
                    </div>
                    <Sparkline values={r.spark} color={color} width={48} height={20} />
                    <div className="w-[76px] text-right tabular-nums">
                      <div className="text-[15px] font-semibold text-ink">{fmtUSD(r.last, 2)}</div>
                      <div className="text-[13px] font-medium" style={{ color }}>
                        {fmtPct(r.pct)}
                      </div>
                    </div>
                  </Link>
                </AnimatedRow>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** ~40 evenly spaced values; a 48px sparkline can't show more. */
function thin(values: number[]): number[] {
  const step = Math.max(1, Math.floor(values.length / 40));
  return values.filter((_, i) => i % step === 0 || i === values.length - 1);
}

function Chip({
  active,
  onClick,
  color,
  children,
}: {
  active: boolean;
  onClick: () => void;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={() => {
        if (!active) haptic("tick");
        onClick();
      }}
      aria-pressed={active}
      className={clsx(
        "press px-3 py-1.5 rounded-full text-[13px] font-semibold border transition-colors shrink-0",
        active
          ? color
            ? "text-black"
            : "text-page"
          : "text-ink-muted border-hairline bg-card-50 hover:text-ink-2"
      )}
      style={
        active
          ? { backgroundColor: color ?? "var(--ink)", borderColor: color ?? "var(--ink)" }
          : undefined
      }
    >
      {children}
    </button>
  );
}
