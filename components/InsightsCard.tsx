"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { haptic } from "@/lib/haptics";
import { fmtPct, fmtSignedUSD, fmtUSD } from "@/lib/portfolio";
import type { RangeAnalysis, RangeMover } from "@/lib/types";
import { TICKER_NAMES, USER_LIST, USERS, type UserId } from "@/lib/picks";
import { spinoffRowSuffix } from "./SpinoffNote";

const MAX_PER_LIST = 3;

/** One card per player on a swipeable rail, best return first. */
export function InsightsCard({ analysis }: { analysis: RangeAnalysis }) {
  const [index, setIndex] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  // New range, new order: back to the leader's card.
  useEffect(() => {
    rail.current?.scrollTo({ left: 0 });
  }, [analysis]);
  const ranked = [...USER_LIST].sort(
    (a, b) => (analysis.perUser[b.id]?.pct ?? 0) - (analysis.perUser[a.id]?.pct ?? 0)
  );
  return (
    <div className="px-4 mt-5">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-[15px] font-semibold text-ink-3">What's driving it</h2>
        <div className="flex gap-1.5">
          {ranked.map((u, i) => (
            <button
              key={u.id}
              type="button"
              aria-label={`Show ${u.name}`}
              aria-current={i === index}
              onClick={() => {
                const el = rail.current;
                el?.children[i]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
              }}
              className="p-1.5 -m-1"
            >
              <span
                className="block h-1.5 rounded-full transition-all"
                style={{
                  width: i === index ? 18 : 6,
                  backgroundColor: i === index ? u.color : "var(--surface-strong)",
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div
        ref={rail}
        className="snap-rail -mx-4 px-4 gap-3"
        onScroll={(e) => {
          const el = e.currentTarget;
          const step = (el.children[0] as HTMLElement).offsetWidth + 12;
          const i = Math.min(ranked.length - 1, Math.round(el.scrollLeft / step));
          if (i !== index) {
            haptic("tick");
            setIndex(i);
          }
        }}
      >
        {ranked.map((u, i) => (
          <div key={u.id} className="w-[88%]">
            <UserPerformersCard
              userId={u.id}
              movers={analysis.perUser[u.id]?.movers ?? []}
              place={i + 1}
              rangePct={analysis.perUser[u.id]?.pct ?? 0}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function UserPerformersCard({
  userId,
  movers,
  place,
  rangePct,
}: {
  userId: UserId;
  movers: RangeMover[];
  place: number;
  rangePct: number;
}) {
  const user = USERS[userId];
  const top = [...movers]
    .filter((m) => m.pct > 0)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, MAX_PER_LIST);
  // Pick the worst-N (most-negative first), then reverse so the list reads
  // top-to-bottom as "less bad → worst." Together with the Top performers
  // list above (descending: best at top), the two sections form one
  // continuous descending-by-pct read — biggest gain at the very top,
  // biggest loss at the very bottom.
  const bottom = [...movers]
    .filter((m) => m.pct < 0)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, MAX_PER_LIST)
    .reverse();
  const placeLabel = ["1st", "2nd", "3rd", "4th"][place - 1] ?? `${place}th`;
  const pctColor = rangePct >= 0 ? "var(--gain)" : "var(--loss)";

  return (
    <div className="h-full rounded-2xl bg-card border border-hairline p-4">
      <Link
        href={`/portfolio/${userId}`}
        className="flex items-center gap-2 mb-3 -mx-1 px-1 py-1 rounded-md active:bg-pressed-40 transition-colors"
      >
        <span
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: user.color }}
        />
        <span className="font-semibold text-[15px] text-ink">{user.name}</span>
        <span className="text-[13px] tabular-nums font-semibold ml-1" style={{ color: pctColor }}>
          {fmtPct(rangePct)}
        </span>
        <span
          className="ml-auto text-[11px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
          style={
            place === 1
              ? { backgroundColor: user.color, color: "#000" }
              : { color: "var(--ink-muted)", border: "1px solid var(--border-strong)" }
          }
        >
          {placeLabel}
        </span>
      </Link>

      {top.length === 0 && bottom.length === 0 ? (
        <p className="text-[13px] text-ink-faint">Flat across the board this range.</p>
      ) : (
        <div className="space-y-3">
          {top.length > 0 && <Section label="Top performers" items={top} />}
          {bottom.length > 0 && (
            <Section label="Bottom performers" items={bottom} />
          )}
        </div>
      )}
    </div>
  );
}

function Section({
  label,
  items,
}: {
  label: string;
  items: RangeMover[];
}) {
  return (
    <div>
      <h3 className="text-[11px] font-bold tracking-[0.12em] uppercase text-ink-faint mb-1.5">
        {label}
      </h3>
      <div className="divide-y divide-hairline-70">
        {items.map((m) => (
          <MoverRow key={m.ticker} mover={m} />
        ))}
      </div>
    </div>
  );
}

function MoverRow({ mover }: { mover: RangeMover }) {
  const positive = mover.pct >= 0;
  const color = positive ? "var(--gain)" : "var(--loss)";
  return (
    <Link
      href={`/stock/${mover.ticker}`}
      className="flex items-center gap-3 py-2 active:bg-pressed-40 transition-colors"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[13px] font-semibold text-ink">{mover.ticker}</span>
          <span className="text-[11px] text-ink-faint tabular-nums">
            {fmtUSD(mover.price, 2)}
          </span>
        </div>
        <div className="text-[11px] text-ink-faint truncate">
          {TICKER_NAMES[mover.ticker] ?? ""}
          {spinoffRowSuffix(mover.ticker) && (
            <span style={{ color: "#F5A623" }}> · {spinoffRowSuffix(mover.ticker)}</span>
          )}
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-[13px] font-semibold tabular-nums" style={{ color }}>
          {fmtPct(mover.pct)}
        </div>
        <div className="text-[11px] tabular-nums" style={{ color }}>
          {fmtSignedUSD(mover.points, 2)}
        </div>
      </div>
    </Link>
  );
}
