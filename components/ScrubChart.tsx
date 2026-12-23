"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { scaleLinear, scaleTime } from "@visx/scale";
import { Line, area as d3Area, line as d3Line } from "@visx/shape";
import { LinearGradient } from "@visx/gradient";
import { curveMonotoneX } from "@visx/curve";
import { ParentSize } from "@visx/responsive";
import { bisector } from "d3-array";
import {
  fmtDateShort,
  fmtDateTimeET,
  fmtPct,
  fmtTimeOfDay,
  fmtUSD,
  regularSessionForDate,
} from "@/lib/portfolio";
import { haptic } from "@/lib/haptics";

export interface ChartSeries {
  id: string;
  color: string;
  data: { date: string; value: number }[];
  /** Name printed at the line's end. Setting it on any series reserves room
   *  on the right edge; leave unset on single-line charts. */
  label?: string;
}

export interface ScrubState {
  index: number;
  date: string;
  values: { id: string; value: number }[];
}

interface Props {
  series: ChartSeries[];
  baseline?: number;
  height?: number;
  onScrub?: (s: ScrubState | null) => void;
  /** When set, force the x-axis to span this date range (used by 1D view). */
  xDomain?: [Date, Date];
  /** When true, draw a pulsing ring at the most recent data point. */
  liveEndpoint?: boolean;
  /**
   * When true, the x-axis is index-based (uniform spacing per data point)
   * instead of time-based. Use this for ranges where the bars are intraday
   * across multiple trading days (the 1W view) so overnight + weekend gaps
   * collapse and the line is continuous, Robinhood-style.
   */
  compactX?: boolean;
}

// Intraday points carry full ISO timestamps; daily points are YYYY-MM-DD.
const fmtPointDate = (d: string) =>
  d.length > 10 ? fmtDateTimeET(d) : fmtDateShort(d);

export function ScrubChart({
  series,
  baseline,
  height = 260,
  onScrub,
  xDomain,
  liveEndpoint,
  compactX,
}: Props) {
  return (
    <div style={{ height }} className="relative w-full select-none">
      <ParentSize debounceTime={20}>
        {({ width, height: h }) =>
          width > 0 && h > 0 ? (
            <ScrubChartInner
              width={width}
              height={h}
              series={series}
              baseline={baseline}
              onScrub={onScrub}
              xDomain={xDomain}
              liveEndpoint={liveEndpoint}
              compactX={compactX}
            />
          ) : null
        }
      </ParentSize>
    </div>
  );
}

const PAD_TOP = 24;
// Room for end-of-line names, and the closest two of them may sit.
const LABEL_GUTTER = 48;
const LABEL_MIN_GAP = 13;
// Bottom padding now reserves room for x-axis tick labels (date / time markers).
// The line itself draws within yScale's range = [height - PAD_BOTTOM, PAD_TOP];
// labels render in the strip below at y = height - LABEL_BASELINE_OFFSET.
const PAD_BOTTOM = 28;
const LABEL_BASELINE_OFFSET = 8;
// Inset for tick labels at the very edges of the chart so "Fri" and "Thu"
// don't hug the screen border. Applied only to label positioning — the data
// line / area / scrub still extend edge-to-edge.
const LABEL_EDGE_PAD = 12;
// Most of the 1D width either extended session may take.
const EXTENDED_SHARE = 0.07;

function regularHours(xDomain: [Date, Date]): [Date, Date] {
  return regularSessionForDate(xDomain[0].toISOString().slice(0, 10));
}

/**
 * The 1D time axis. Regular hours get nearly all the width; pre-market and
 * after-hours are squeezed into slivers, since little happens in them and at
 * true scale they filled 40% of the chart. After-hours takes no room until
 * there are bars for it. Before the bell, pre-market is all there is, so it
 * gets the whole chart.
 */
function sessionAxis(xDomain: [Date, Date], dates: Date[], plotW: number) {
  const [open, close] = regularHours(xDomain);
  const first = dates[0] ?? open;
  const last = dates[dates.length - 1] ?? open;
  if (dates.length > 0 && last <= open) {
    return { domain: [xDomain[0], open], range: [0, plotW] };
  }
  const trueShare = (ms: number) =>
    Math.min(EXTENDED_SHARE, ms / (close.getTime() - open.getTime()));
  const pre = first < open ? plotW * EXTENDED_SHARE : 0;
  const post = plotW * trueShare(Math.max(0, last.getTime() - close.getTime()));
  const domain = [open, close];
  const range = [pre, plotW - post];
  if (pre > 0) {
    domain.unshift(xDomain[0]);
    range.unshift(0);
  }
  if (post > 0) {
    domain.push(last);
    range.push(plotW);
  }
  return { domain, range };
}

function ScrubChartInner({
  width,
  height,
  series,
  baseline,
  onScrub,
  xDomain,
  liveEndpoint,
  compactX,
}: {
  width: number;
  height: number;
  series: ChartSeries[];
  baseline?: number;
  onScrub?: (s: ScrubState | null) => void;
  xDomain?: [Date, Date];
  liveEndpoint?: boolean;
  compactX?: boolean;
}) {
  const dates = useMemo(() => {
    const longest = series.reduce(
      (acc, s) => (s.data.length > acc.data.length ? s : acc),
      series[0]
    );
    // Date strings here can be either "YYYY-MM-DD" (daily) or full ISO (intraday).
    return longest?.data.map((d) => new Date(d.date.length > 10 ? d.date : d.date + "T00:00:00Z")) ?? [];
  }, [series]);

  const hasLabels = series.some((s) => s.label);
  const plotW = Math.max(1, width - (hasLabels ? LABEL_GUTTER : 0));

  // Signature of the plotted window. Changes on a range switch (different
  // first date / point count / series set) but NOT on scrub or re-render —
  // drives the morph from the old lines to the new ones exactly when the
  // user is looking at a new window.
  const drawKey = useMemo(
    () =>
      `${series.map((s) => s.id).join(",")}|${dates.length}|${
        dates[0]?.getTime() ?? 0
      }`,
    [series, dates]
  );

  // In compactX mode the x-axis is index-based (one slot per data point) so
  // overnight / weekend gaps disappear visually. Tick labels are placed at
  // day-boundary indices and labeled with the date there.
  const indexScale = useMemo(() => {
    if (!compactX || dates.length === 0) return null;
    return scaleLinear({
      domain: [0, Math.max(1, dates.length - 1)],
      range: [0, plotW],
    });
  }, [compactX, dates.length, plotW]);

  const timeScale = useMemo(() => {
    if (compactX) return null;
    if (xDomain) {
      const { domain, range } = sessionAxis(xDomain, dates, plotW);
      return scaleTime({ domain, range });
    }
    if (dates.length === 0) return null;
    return scaleTime({
      domain: [dates[0], dates[dates.length - 1]],
      range: [0, plotW],
    });
  }, [dates, plotW, xDomain, compactX]);

  // x-pixel for a given data-point index. Branches once at the top of the
  // render so the rest of the SVG is identical between modes.
  const xAt = (i: number): number => {
    if (compactX && indexScale) return indexScale(i);
    if (timeScale) return timeScale(dates[i]);
    return 0;
  };

  const yScale = useMemo(() => {
    if (series.length === 0) return null;
    let min = Infinity;
    let max = -Infinity;
    for (const s of series) {
      for (const d of s.data) {
        if (d.value < min) min = d.value;
        if (d.value > max) max = d.value;
      }
    }
    if (baseline !== undefined) {
      if (baseline < min) min = baseline;
      if (baseline > max) max = baseline;
    }
    const padding = (max - min) * 0.08 || 1;
    return scaleLinear({
      domain: [min - padding, max + padding],
      range: [height - PAD_BOTTOM, PAD_TOP],
    });
  }, [series, baseline, height]);

  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  // Screen-reader output. `lastIdxRef` is a plain ref write on the scrub hot
  // path (no alloc, no setState); `announce` is set once, on pointerup only.
  const lastIdxRef = useRef<number | null>(null);
  const [announce, setAnnounce] = useState("");

  // Normalized charts (Compare) plot fractions around baseline 0, so values
  // read as percentages; otherwise they're dollars.
  const pctMode = baseline === 0;
  const fmtVal = useCallback(
    (v: number) => (pctMode ? fmtPct(v) : fmtUSD(v, 0)),
    [pctMode]
  );

  const summary = useMemo(() => {
    const data = series[0]?.data;
    if (!data || data.length === 0) return "Price chart, no data";
    let hi = data[0];
    let lo = data[0];
    for (const d of data) {
      if (d.value > hi.value) hi = d;
      if (d.value < lo.value) lo = d;
    }
    const first = data[0].value;
    const last = data[data.length - 1].value;
    let move: string;
    if (pctMode) {
      const diff = last - first;
      move = `${diff >= 0 ? "Up" : "Down"} ${(Math.abs(diff) * 100).toFixed(1)}%`;
    } else if (first !== 0) {
      const pct = (last - first) / first;
      move = `${pct >= 0 ? "Up" : "Down"} ${(Math.abs(pct) * 100).toFixed(1)}%`;
    } else {
      move = "Change unavailable";
    }
    const more =
      series.length > 1
        ? ` Showing ${series[0].id}, ${series.length} lines total.`
        : "";
    return `${move} over this range. High ${fmtVal(hi.value)} on ${fmtPointDate(hi.date)}, low ${fmtVal(lo.value)} on ${fmtPointDate(lo.date)}.${more}`;
  }, [series, pctMode, fmtVal]);
  const containerRef = useRef<SVGSVGElement>(null);

  const dateBisect = useMemo(() => bisector<Date, Date>((d) => d).left, []);
  const seriesRef = useRef(series);
  seriesRef.current = series;
  const onScrubRef = useRef(onScrub);
  onScrubRef.current = onScrub;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;
  const landmarkRef = useRef<string | null>(null);

  const reportScrub = useCallback((idx: number | null) => {
    if (idx != null) {
      lastIdxRef.current = idx;
      // Tick when the finger passes something meaningful: a lead change when
      // several lines race, otherwise crossing the range's starting value.
      const mark = landmarkAt(seriesRef.current, baselineRef.current, idx);
      if (landmarkRef.current !== null && landmarkRef.current !== mark) haptic("tick");
      landmarkRef.current = mark;
    } else {
      landmarkRef.current = null;
    }
    setScrubIdx(idx);
    const cb = onScrubRef.current;
    if (!cb) return;
    if (idx == null) {
      cb(null);
      return;
    }
    const s = seriesRef.current;
    const date = s[0]?.data[idx]?.date;
    if (!date) return;
    const values = s
      .map((ss) => ({ id: ss.id, value: ss.data[idx]?.value }))
      .filter((v) => v.value != null) as { id: string; value: number }[];
    cb({ index: idx, date, values });
  }, []);

  const indexAt = useCallback(
    (clientX: number): number | null => {
      if (!containerRef.current || dates.length === 0) return null;
      const rect = containerRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(plotW, clientX - rect.left));
      let finalIdx: number;
      if (compactX && indexScale) {
        // Index-based: pixel → fractional index → nearest integer.
        const fIdx = (indexScale.invert(x) as number) ?? 0;
        finalIdx = Math.min(
          dates.length - 1,
          Math.max(0, Math.round(fIdx))
        );
      } else if (timeScale) {
        const xDate = timeScale.invert(x);
        const idx = Math.min(
          dates.length - 1,
          Math.max(0, dateBisect(dates, xDate))
        );
        const left = dates[Math.max(0, idx - 1)];
        const right = dates[idx];
        finalIdx =
          idx > 0 &&
          Math.abs(left.getTime() - xDate.getTime()) <
            Math.abs(right.getTime() - xDate.getTime())
            ? idx - 1
            : idx;
      } else {
        return null;
      }
      return finalIdx;
    },
    [timeScale, indexScale, compactX, dates, plotW, dateBisect]
  );

  // Fingers on the chart, by pointer id. One finger scrubs; two measure the
  // change between them (the page follows the later one).
  const pointers = useRef(new Map<number, number>());
  const [measureFrom, setMeasureFrom] = useState<number | null>(null);

  const handlePointers = useCallback(() => {
    const idx = [...pointers.current.values()]
      .slice(0, 2)
      .map(indexAt)
      .filter((i): i is number => i != null)
      .sort((a, b) => a - b);
    if (idx.length === 0) return;
    setMeasureFrom(idx.length === 2 && idx[0] !== idx[1] ? idx[0] : null);
    reportScrub(idx[idx.length - 1]);
  }, [indexAt, reportScrub]);

  const releasePointer = useCallback(
    (id: number) => {
      pointers.current.delete(id);
      if (pointers.current.size > 0) {
        handlePointers();
        return true;
      }
      setMeasureFrom(null);
      reportScrub(null);
      return false;
    },
    [handlePointers, reportScrub]
  );

  // Geometry is memoized so a scrub (which re-renders per move) reuses it.
  const paths = useMemo(() => {
    if (!yScale || dates.length === 0) return [];
    const x = (i: number) =>
      compactX && indexScale ? indexScale(i) : timeScale ? timeScale(dates[i]) : 0;
    // A line per player, but only one fill — stacked translucent areas turn
    // to mud. Compare fills the current leader; other charts, the subject.
    const last = (s: ChartSeries) => s.data[s.data.length - 1]?.value ?? -Infinity;
    const filled = pctMode
      ? series.reduce((a, b) => (last(b) > last(a) ? b : a), series[0])
      : series[0];
    return series
      .map((s) => ({ s, data: s.data.slice(0, dates.length) }))
      .filter(({ data }) => data.length > 0)
      .map(({ s, data }) => {
        type P = (typeof data)[number];
        const px = (_: P, i: number) => x(i);
        const py = (d: P) => yScale(d.value);
        return {
          s,
          line: d3Line<P>({ x: px, y: py, curve: curveMonotoneX })(data) ?? "",
          area:
            s === filled
              ? d3Area<P>({ x: px, y0: height - PAD_BOTTOM, y1: py, curve: curveMonotoneX })(
                  data
                ) ?? ""
              : null,
          samples: samplePolyline(data.map((d, i) => [x(i), yScale(d.value)])),
          endX: x(data.length - 1),
          endY: yScale(data[data.length - 1].value),
        };
      });
  }, [series, dates, yScale, compactX, indexScale, timeScale, height, pctMode]);

  const { register, finish: finishMorph } = useMorph(paths, drawKey, height - PAD_BOTTOM);

  const endLabels = useMemo(() => {
    // One shared column, even when a feed's last bar lands a little earlier.
    const x = Math.max(0, ...paths.map((p) => p.endX)) + 9;
    const items = paths
      .filter((p) => p.s.label)
      .map((p) => ({ id: p.s.id, text: p.s.label!, color: p.s.color, x, y: p.endY }))
      .sort((a, b) => a.y - b.y);
    // Push overlapping names down, then pull the stack back up if it ran off
    // the bottom of the plot.
    for (let i = 1; i < items.length; i++)
      items[i].y = Math.max(items[i].y, items[i - 1].y + LABEL_MIN_GAP);
    let floor = height - PAD_BOTTOM;
    for (let i = items.length - 1; i >= 0; i--) {
      items[i].y = Math.min(items[i].y, floor);
      floor = items[i].y - LABEL_MIN_GAP;
    }
    return items;
  }, [paths, height]);

  const haveScale = compactX ? indexScale != null : timeScale != null;
  if (!haveScale || !yScale || dates.length === 0) return null;

  const dateAt = (i: number) => series[0]?.data[i]?.date;
  const baselineY = baseline !== undefined ? yScale(baseline) : null;

  // X-axis tick labels. Two modes:
  //   • compactX (index-based, gap-collapsed): place a tick at each
  //     trading-day boundary. Format = weekday short ("Mon", "Tue").
  //   • time-based: 3–5 evenly distributed time positions. Format adapts
  //     to span (hour/weekday/month/year).
  const regular = xDomain ? regularHours(xDomain) : null;
  const xTicks = compactX
    ? computeXTicksCompact(dates, xAt)
    : xDomain
      ? computeXTicksSession(timeScale!, regular!)
      : computeXTicksTime(timeScale!, plotW, dates);
  // Nothing to contrast with before the bell, when pre-market fills the chart.
  const session =
    regular && dates[dates.length - 1] > regular[0]
      ? regular.map((d) => Math.min(plotW, Math.max(0, timeScale!(d))))
      : null;

  return (
    <>
    <svg
      ref={containerRef}
      width={width}
      height={height}
      role="img"
      aria-label={summary}
      style={{ touchAction: "none", overflow: "visible" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        finishMorph();
        pointers.current.set(e.pointerId, e.clientX);
        handlePointers();
      }}
      onPointerMove={(e) => {
        if (e.buttons === 0 && e.pointerType === "mouse") return;
        if (
          e.currentTarget.hasPointerCapture(e.pointerId) ||
          e.pointerType === "mouse"
        ) {
          pointers.current.set(e.pointerId, e.clientX);
          handlePointers();
        }
      }}
      onPointerUp={(e) => {
        if (releasePointer(e.pointerId)) return;
        const i = lastIdxRef.current;
        const pt = i == null ? undefined : series[0]?.data[i];
        if (pt) setAnnounce(`${fmtPointDate(pt.date)}, ${fmtVal(pt.value)}`);
        lastIdxRef.current = null;
      }}
      onPointerCancel={(e) => releasePointer(e.pointerId)}
      onPointerLeave={(e) => releasePointer(e.pointerId)}
    >
      <defs>
        {series.map((s) => (
          <LinearGradient
            key={s.id}
            id={`grad-${s.id}`}
            from={s.color}
            to={s.color}
            fromOpacity={series.length > 1 ? 0.18 : 0.32}
            toOpacity={0}
          />
        ))}
      </defs>

      {baselineY != null && (
        <Line
          from={{ x: 0, y: baselineY }}
          to={{ x: width, y: baselineY }}
          stroke="var(--chart-baseline)"
          strokeWidth={1}
          strokeDasharray="3,4"
        />
      )}

      {/* Pre-market and after-hours, tinted so the regular session stands out. */}
      {session && (
        <g fill="var(--chart-session)" pointerEvents="none">
          <rect x={0} y={PAD_TOP - 8} width={Math.max(0, session[0])} height={height - PAD_BOTTOM - PAD_TOP + 8} />
          <rect
            x={session[1]}
            y={PAD_TOP - 8}
            width={Math.max(0, plotW - session[1])}
            height={height - PAD_BOTTOM - PAD_TOP + 8}
          />
        </g>
      )}

      {/* First paint draws in with CSS. After that useMorph reshapes the same
          <path> elements when drawKey changes, writing `d` straight to the
          DOM; a finger landing on the chart ends it at once, so a scrub never
          competes with it. */}
      {paths.map((p) =>
        p.area ? (
          <g key={`area-${p.s.id}`} className="chart-area-in">
            <path ref={register(p.s.id, "area")} d={p.area} fill={`url(#grad-${p.s.id})`} />
          </g>
        ) : null
      )}

      {paths.map((p) => (
        <path
          key={`line-${p.s.id}`}
          ref={register(p.s.id, "line")}
          d={p.line}
          fill="none"
          stroke={p.s.color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={1}
          className="chart-line-draw"
        />
      ))}

      {/* X-axis tick labels — subtle date / time markers along the bottom.
          Edge labels are nudged inward by LABEL_EDGE_PAD so the text doesn't
          hug the screen border. The data line / area still extend full-width. */}
      {xTicks.map((tick, i) => {
        const isFirst = i === 0;
        const isLast = i === xTicks.length - 1;
        // Session ticks sit mid-axis, so they never need edge anchoring.
        const anchor = xDomain ? "middle" : isFirst ? "start" : isLast ? "end" : "middle";
        const cx = xDomain
          ? tick.x
          : isFirst
          ? Math.max(tick.x, LABEL_EDGE_PAD)
          : isLast
            ? Math.min(tick.x, plotW - LABEL_EDGE_PAD)
            : tick.x;
        return (
          <text
            key={`tick-${i}`}
            x={cx}
            y={height - LABEL_BASELINE_OFFSET}
            textAnchor={anchor}
            fontSize={11}
            fontWeight={500}
            fill="var(--chart-axis-label)"
            pointerEvents="none"
          >
            {tick.label}
          </text>
        );
      })}

      {endLabels.map((l) => (
        <text
          key={`end-${l.id}`}
          x={l.x}
          y={l.y + 3.5}
          fontSize={11}
          fontWeight={600}
          fill={l.color}
          pointerEvents="none"
        >
          {l.text}
        </text>
      ))}

      {liveEndpoint && scrubIdx == null &&
        series.map((s) => {
          const last = s.data[s.data.length - 1];
          if (!last) return null;
          const cx = xAt(s.data.length - 1);
          const cy = yScale(last.value);
          return (
            <g key={`live-${s.id}`} pointerEvents="none">
              <circle
                cx={cx}
                cy={cy}
                r={4}
                fill={s.color}
                style={{ animation: "livePulseFill 1.6s ease-out infinite" }}
              />
              <circle
                cx={cx}
                cy={cy}
                r={4}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                style={{ animation: "livePulseRing 1.6s ease-out infinite" }}
                opacity={0.7}
              />
            </g>
          );
        })}

      {scrubIdx != null && (
        <g pointerEvents="none">
          {/* Fade everything outside the part being read: what comes after the
              finger, or both sides of a two-finger measurement. */}
          <g fill="var(--chart-dim, var(--surface-page))" opacity={0.62}>
            {measureFrom != null && (
              <rect x={0} y={0} width={xAt(measureFrom)} height={height - PAD_BOTTOM} />
            )}
            <rect
              x={xAt(scrubIdx)}
              y={0}
              width={Math.max(0, plotW - xAt(scrubIdx) + 2)}
              height={height - PAD_BOTTOM}
            />
          </g>
          {[measureFrom, scrubIdx].map((i) =>
            i == null ? null : (
              <Line
                key={i}
                from={{ x: xAt(i), y: PAD_TOP - 4 }}
                to={{ x: xAt(i), y: height - PAD_BOTTOM }}
                stroke="var(--chart-scrub-line)"
                strokeWidth={1}
              />
            )
          )}
          {series.map((s) => {
            const v = s.data[scrubIdx]?.value;
            if (v == null) return null;
            return (
              <g key={`pt-${s.id}`}>
                <circle
                  cx={xAt(scrubIdx)}
                  cy={yScale(v)}
                  r={6}
                  fill={s.color}
                  opacity={0.25}
                />
                <circle
                  cx={xAt(scrubIdx)}
                  cy={yScale(v)}
                  r={3.5}
                  fill={s.color}
                  stroke="#000"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}
        </g>
      )}
    </svg>
    {scrubIdx != null && measureFrom == null && dateAt(scrubIdx) && (
      <div
        className="absolute top-0 pointer-events-none text-[11px] font-semibold tabular-nums text-ink-muted whitespace-nowrap -translate-x-1/2"
        style={{ left: Math.max(40, Math.min(width - 40, xAt(scrubIdx))) }}
      >
        {fmtScrubTag(dateAt(scrubIdx)!)}
      </div>
    )}
    {scrubIdx != null && measureFrom != null && (
      <div className="absolute top-0 inset-x-0 flex justify-center pointer-events-none">
        <div className="rounded-xl bg-solid border border-hairline px-3 py-1.5 text-[11px] font-semibold tabular-nums text-ink-2 max-w-[92%]">
          <div className="text-center text-ink-muted">
            {fmtScrubTag(dateAt(measureFrom)!)} to {fmtScrubTag(dateAt(scrubIdx)!)}
          </div>
          <div className="flex flex-wrap justify-center gap-x-3">
            {(pctMode ? series : series.slice(0, 1)).map((s) => {
              const a = s.data[measureFrom]?.value;
              const b = s.data[scrubIdx]?.value;
              if (a == null || b == null) return null;
              // Normalized lines hold returns, so compound them back out;
              // dollar lines divide directly.
              const change = pctMode ? (1 + b) / (1 + a) - 1 : a === 0 ? 0 : b / a - 1;
              return (
                <span key={s.id} className="inline-flex items-center gap-1">
                  {series.length > 1 && (
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                  )}
                  <span style={{ color: change >= 0 ? "var(--gain)" : "var(--loss)" }}>
                    {fmtPct(change)}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      </div>
    )}
    <span aria-live="polite" className="sr-only">
      {announce}
    </span>
    </>
  );
}

/** Date or time under the finger, short enough to float over the chart. */
function fmtScrubTag(date: string): string {
  if (date.length <= 10) return fmtDateShort(date);
  const day = new Date(date).toLocaleDateString("en-US", { weekday: "short" });
  return `${day} ${fmtTimeOfDay(date)}`;
}

/** Identifies which side of a meaningful line a data point is on. */
function landmarkAt(
  series: ChartSeries[],
  baseline: number | undefined,
  idx: number
): string {
  if (baseline === 0 && series.length > 1) {
    let id = "";
    let best = -Infinity;
    for (const s of series) {
      const v = s.data[idx]?.value;
      if (v != null && v > best) {
        best = v;
        id = s.id;
      }
    }
    return id;
  }
  return (series[0]?.data[idx]?.value ?? 0) >= (baseline ?? 0) ? "above" : "below";
}

type Pt = [number, number];
const MORPH_POINTS = 72;
const MORPH_MS = 380;

/** The polyline resampled to a fixed count, evenly spaced along x. */
function samplePolyline(pts: Pt[]): Pt[] {
  const x0 = pts[0][0];
  const x1 = pts[pts.length - 1][0];
  let j = 0;
  return Array.from({ length: MORPH_POINTS }, (_, k) => {
    const x = x0 + ((x1 - x0) * k) / (MORPH_POINTS - 1);
    while (j < pts.length - 2 && pts[j + 1][0] < x) j++;
    const a = pts[j];
    const b = pts[Math.min(j + 1, pts.length - 1)];
    const t = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
    return [x, a[1] + (b[1] - a[1]) * t] as Pt;
  });
}

interface MorphPath {
  s: ChartSeries;
  line: string;
  area: string | null;
  samples: Pt[];
}

/**
 * Reshapes the chart's lines from the previous window to the new one when
 * `morphKey` changes. Runs on requestAnimationFrame but only writes `d`
 * attributes — no React renders — and always finishes on the exact path React
 * rendered. Lines that weren't on screen before just appear (CSS draw-in).
 */
function useMorph(paths: MorphPath[], morphKey: string, floorY: number) {
  const els = useRef(new Map<string, SVGPathElement>());
  const refs = useRef(new Map<string, (el: SVGPathElement | null) => void>());
  const shown = useRef(new Map<string, Pt[]>());
  const target = useRef({ paths, floorY });
  const raf = useRef<number | null>(null);
  const key = useRef(morphKey);

  const settle = useCallback(() => {
    if (raf.current != null) cancelAnimationFrame(raf.current);
    raf.current = null;
    for (const p of target.current.paths) {
      els.current.get(`${p.s.id}:line`)?.setAttribute("d", p.line);
      if (p.area) els.current.get(`${p.s.id}:area`)?.setAttribute("d", p.area);
    }
    shown.current = new Map(target.current.paths.map((p) => [p.s.id, p.samples]));
  }, []);

  useLayoutEffect(() => {
    target.current = { paths, floorY };
    if (key.current === morphKey) {
      if (raf.current == null) settle();
      return;
    }
    key.current = morphKey;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      settle();
      return;
    }
    if (raf.current != null) cancelAnimationFrame(raf.current);
    const from = shown.current;
    const begin = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / MORPH_MS));
      if (t >= 1) {
        settle();
        return;
      }
      const k = 1 - Math.pow(1 - t, 3);
      const next = new Map<string, Pt[]>();
      for (const p of target.current.paths) {
        const a = from.get(p.s.id);
        if (!a) continue;
        const pts = p.samples.map(
          (b, i) => [a[i][0] + (b[0] - a[i][0]) * k, a[i][1] + (b[1] - a[i][1]) * k] as Pt
        );
        next.set(p.s.id, pts);
        const d = "M" + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L");
        els.current.get(`${p.s.id}:line`)?.setAttribute("d", d);
        if (p.area) {
          const f = target.current.floorY;
          els.current
            .get(`${p.s.id}:area`)
            ?.setAttribute("d", `${d}L${pts[pts.length - 1][0]},${f}L${pts[0][0]},${f}Z`);
        }
      }
      shown.current = next;
      raf.current = requestAnimationFrame(frame);
    };
    frame(begin);
  }, [paths, morphKey, floorY, settle]);

  useLayoutEffect(
    () => () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
      raf.current = null;
    },
    []
  );

  // Stable ref callback per element, so React doesn't detach and re-attach
  // every path on every render.
  const register = useCallback((id: string, kind: "line" | "area") => {
    const k = `${id}:${kind}`;
    let fn = refs.current.get(k);
    if (!fn) {
      fn = (el) => {
        if (el) els.current.set(k, el);
        else els.current.delete(k);
      };
      refs.current.set(k, fn);
    }
    return fn;
  }, []);

  const finish = useCallback(() => {
    if (raf.current != null) settle();
  }, [settle]);

  return { register, finish };
}

interface XTick {
  /** Pre-resolved x-pixel position. */
  x: number;
  label: string;
}

/**
 * Time-mode ticks: 3–5 evenly distributed positions across the time domain.
 * Format adapts to the span (hour / weekday / month / year).
 */
function computeXTicksTime(
  timeScale: ReturnType<typeof scaleTime>,
  width: number,
  dates: Date[]
): XTick[] {
  if (dates.length === 0) return [];
  const domain = timeScale.domain();
  const start = domain[0] as Date;
  const end = domain[1] as Date;
  const spanMs = end.getTime() - start.getTime();
  const spanDays = spanMs / 86_400_000;

  const targetCount = Math.max(2, Math.min(5, Math.floor(width / 90)));

  // Generate evenly spaced positions across [start, end]. Using xScale.ticks()
  // would also work but produces non-uniform spacing for sub-day domains.
  const ticks: { date: Date; x: number }[] = [];
  for (let i = 0; i < targetCount; i++) {
    const t = start.getTime() + (spanMs * i) / (targetCount - 1);
    const date = new Date(t);
    ticks.push({ date, x: Number(timeScale(date)) });
  }

  return ticks.map((tk) => ({ x: tk.x, label: formatXTick(tk.date, spanDays) }));
}

/**
 * 1D ticks: whole hours at 10, 12 and 2 ET, or 8 and 9 before the bell (labels
 * are in the viewer's clock).
 */
function computeXTicksSession(
  timeScale: ReturnType<typeof scaleTime>,
  [open, close]: [Date, Date]
): XTick[] {
  const domain = timeScale.domain() as Date[];
  const premarket = domain[domain.length - 1] <= open;
  return (premarket ? [-1.5, -0.5] : [0.5, 2.5, 4.5])
    .map((h) => new Date(open.getTime() + h * 3_600_000))
    .filter((d) => d < close)
    .map((d) => ({ x: Number(timeScale(d)), label: formatXTick(d, 0) }));
}

/**
 * Compact-mode ticks: place a label at each trading-day boundary in the
 * data-point array. Used when the x-axis is index-based (overnight + weekend
 * gaps are collapsed) so the labels still tell you which day each segment
 * of the line belongs to.
 */
function computeXTicksCompact(
  dates: Date[],
  xAt: (i: number) => number
): XTick[] {
  if (dates.length === 0) return [];
  // Find the index of every distinct trading day's first bar.
  const dayBoundaries: number[] = [0];
  for (let i = 1; i < dates.length; i++) {
    const prev = dates[i - 1];
    const cur = dates[i];
    if (
      prev.getUTCFullYear() !== cur.getUTCFullYear() ||
      prev.getUTCMonth() !== cur.getUTCMonth() ||
      prev.getUTCDate() !== cur.getUTCDate()
    ) {
      dayBoundaries.push(i);
    }
  }
  // Place the tick a hair to the right of the boundary (i.e., at the first
  // bar of that day) so labels don't visually clip with the previous day.
  return dayBoundaries.map((i) => ({
    x: xAt(i),
    label: dates[i].toLocaleDateString("en-US", { weekday: "short" }),
  }));
}

function formatXTick(d: Date, spanDays: number): string {
  if (spanDays < 1) {
    // Intraday: "10am" / "2:30pm"
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: d.getMinutes() === 0 ? undefined : "2-digit",
      hour12: true,
    }).toLowerCase().replace(/\s+/g, "");
  }
  if (spanDays < 14) {
    // ~Week: weekday short
    return d.toLocaleDateString("en-US", { weekday: "short" });
  }
  if (spanDays < 100) {
    // ~Month / quarter: "May 7"
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  if (spanDays < 366) {
    // ~Year: "May"
    return d.toLocaleDateString("en-US", { month: "short" });
  }
  // Multi-year: "May '26"
  const m = d.toLocaleDateString("en-US", { month: "short" });
  const y = String(d.getFullYear()).slice(-2);
  return `${m} '${y}`;
}
