"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ScrubChart, type ScrubState } from "./ScrubChart";
import { RangeTabs } from "./RangeTabs";
import { PriceHeader } from "./PriceHeader";
import {
  dividendsReceived,
  filterRange,
  fmtDateLong,
  fmtDateShort,
  currentValueOf,
  fmtPct,
  fmtSignedUSD,
  fmtTimeOfDay,
  fmtUSD,
  intradayTickerSeries,
  isMarketLive,
  sessionBoundsForDate,
  sharesFor,
  weeklyTickerSeries,
} from "@/lib/portfolio";
import type { Range, TickerSeries } from "@/lib/types";
import { TICKER_OWNERS, USERS, type UserId } from "@/lib/picks";
import { accentFor, useP3 } from "@/lib/color";
import { MarketStateBadge } from "./MarketStateBadge";
import { DigestPanel } from "./DigestPanel";
import { FundamentalsPanel } from "./FundamentalsPanel";
import { SpinoffBanner } from "./SpinoffNote";
import { useDigests } from "@/lib/digests";
import type { TickerFundamentals } from "@/lib/types";

interface Props {
  series: TickerSeries;
  intradayDate: string;
  generatedAt: string;
  fundamentals: TickerFundamentals | null;
  // Per-owner share counts for spin-off children (e.g. HONA), where shares are
  // derived from the parent position (parentShares × ratio) rather than a
  // $100k/N pick. Omitted for normal tickers — PositionCard falls back to
  // sharesFor. Keyed by UserId.
  ownerShares?: Record<UserId, number>;
}

export function StockView({ series, intradayDate, generatedAt, fundamentals, ownerShares }: Props) {
  const p3 = useP3();
  const [range, setRange] = useState<Range>("ALL");
  const [scrub, setScrub] = useState<ScrubState | null>(null);
  const { loading: digestsLoading, getDigest } = useDigests();

  // Force scroll-to-top on mount. Without this, Next.js's scroll restoration
  // can land the user mid-page when they tap a holding from a scrolled
  // portfolio view — they expect to start at the stock's chart, not at
  // wherever the portfolio scroll position was. Skip if there's a hash so
  // we don't break any future deep-link-to-section behavior.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash) return;
    window.scrollTo(0, 0);
  }, []);

  const owners: UserId[] = TICKER_OWNERS[series.ticker] ?? [];
  // First owner's accent (P3-upgraded on wide-gamut screens) is the page
  // identity; multi-owner tickers keep per-owner dots on their PositionCards.
  const accentColor = owners.length > 0 ? accentFor(USERS[owners[0]], p3) : "#888";

  const closesAsPoints = useMemo(
    () => series.closes.map((c) => ({ date: c.date, value: c.close })),
    [series]
  );

  const isIntraday = range === "1D";
  const intraday = useMemo(
    () => intradayTickerSeries(series, intradayDate),
    [series, intradayDate]
  );
  const weekly = useMemo(() => weeklyTickerSeries(series), [series]);
  const isWeeklyHourly = range === "1W" && weekly != null;
  const live = useMemo(() => isMarketLive(series.intraday), [series.intraday]);

  const ranged = useMemo(() => {
    if (isIntraday) return intraday.points;
    if (isWeeklyHourly) return weekly!;
    return filterRange(closesAsPoints, range);
  }, [isIntraday, isWeeklyHourly, intraday, weekly, closesAsPoints, range]);
  const baseline = isIntraday ? intraday.previousClose : ranged[0]?.value ?? 0;
  // Headline price = the live current price, identical on every range tab; the
  // range only moves the baseline (and thus the % change + chart).
  const last = currentValueOf(intraday, closesAsPoints) ?? baseline;
  const scrubVal = scrub?.values.find((v) => v.id === series.ticker)?.value;
  const price = scrubVal ?? last;
  const scrubLabel = scrub
    ? scrub.date.length > 10
      ? fmtTimeOfDay(scrub.date)
      : fmtDateLong(scrub.date)
    : null;

  const xDomain = isIntraday ? sessionBoundsForDate(intradayDate) : undefined;
  const lastDate = series.closes[series.closes.length - 1].date;
  const dividends = series.dividends ?? [];

  return (
    <div className="pb-24" style={{ "--accent": accentColor } as CSSProperties}>
      <PriceHeader
        dataAt={isIntraday ? undefined : generatedAt}
        freshKey={generatedAt}
        ticker={series.ticker}
        title={series.name}
        value={price}
        baseline={baseline}
        scrubDate={scrubLabel}
        fractionDigits={2}
      />

      {isIntraday && <MarketStateBadge generatedAt={generatedAt} />}

      <ScrubChart
        series={[{ id: series.ticker, color: accentColor, data: ranged }]}
        onScrub={setScrub}
        height={260}
        xDomain={xDomain}
        liveEndpoint={isIntraday && live}
        baseline={baseline}
        compactX={isWeeklyHourly}
      />

      <RangeTabs value={range} onChange={setRange} accent={accentColor} />

      <DigestPanel
        digest={getDigest(series.ticker, range)}
        loading={digestsLoading}
        range={range}
      />

      <SpinoffBanner ticker={series.ticker} />

      {owners.length === 0 ? (
        <div className="px-4 mt-3 text-[13px] text-ink-faint">
          Not held by any player.
        </div>
      ) : (
        <PositionsCard
          owners={owners}
          series={series}
          currentPrice={price}
          lastDate={lastDate}
          ownerShares={ownerShares}
        />
      )}

      <FundamentalsPanel
        fundamentals={fundamentals}
        accentColor={accentColor}
      />

      {dividends.length > 0 && (
        <div className="px-4 mt-5">
          <h2 className="text-[15px] font-semibold text-ink-3 mb-2">
            Dividends per share
          </h2>
          <div className="rounded-2xl bg-card border border-hairline divide-y divide-hairline">
            {dividends.map((d) => (
              <div
                key={d.date}
                className="flex items-center justify-between px-4 py-3"
              >
                <span className="text-[13px] text-ink-muted">{fmtDateShort(d.date)}</span>
                <span className="text-[15px] tabular-nums text-ink">
                  {fmtUSD(d.amount, 4)} per share
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Every holder of this stock in one card: what it's worth and what it has
 *  returned come first, then the price they all got in at. */
function PositionsCard({
  owners,
  series,
  currentPrice,
  lastDate,
  ownerShares,
}: {
  owners: UserId[];
  series: TickerSeries;
  currentPrice: number;
  lastDate: string;
  ownerShares?: Record<UserId, number>;
}) {
  const p3 = useP3();
  const paysDividends = (series.dividends?.length ?? 0) > 0;
  return (
    <div className="px-4 mt-4">
      <h2 className="text-[15px] font-semibold text-ink-3 mb-2">
        {owners.length > 1 ? "Positions" : "Position"}
      </h2>
      <div className="rounded-2xl bg-card border border-hairline divide-y divide-hairline overflow-hidden">
        {owners.map((id) => {
          const shares = ownerShares?.[id] ?? sharesFor(id, series);
          const cost = shares * series.startClose;
          const value =
            shares * currentPrice + dividendsReceived(series, shares, lastDate);
          const ret = cost === 0 ? 0 : (value - cost) / cost;
          return (
            <Link
              key={id}
              href={`/portfolio/${id}`}
              className="press flex items-center gap-3 px-4 py-3 active:bg-pressed"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: accentFor(USERS[id], p3) }}
              />
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-ink">
                  {USERS[id].name}
                </span>
                <span className="block text-[13px] text-ink-faint tabular-nums">
                  {shares.toFixed(2)} shares, {fmtUSD(cost, 0)} in
                </span>
              </span>
              <span className="text-right">
                <span className="block text-[17px] font-semibold text-ink tabular-nums">
                  {fmtUSD(value)}
                </span>
                <span
                  className="block text-[13px] font-medium tabular-nums"
                  style={{ color: ret >= 0 ? "var(--gain)" : "var(--loss)" }}
                >
                  {fmtPct(ret)} ({fmtSignedUSD(value - cost, 0)})
                </span>
              </span>
            </Link>
          );
        })}
        <div className="px-4 py-3 text-[13px] text-ink-faint tabular-nums">
          Bought at {fmtUSD(series.startClose, 2)} on {fmtDateShort(series.closes[0].date)}
          {paysDividends && ". Value and return include dividends"}
        </div>
      </div>
    </div>
  );
}
