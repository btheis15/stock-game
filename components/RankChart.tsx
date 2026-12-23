"use client";

// Standings over time as crossing lines: one lane per place, 1st on top. Tap a
// name (or drag across) to follow the race. Fixed viewBox, so no measuring.
import { useMemo, useState } from "react";
import { computeRankSamples } from "@/lib/rank-history";
import { USERS, type UserId } from "@/lib/picks";
import { accentFor, useP3 } from "@/lib/color";
import { fmtDateLong, fmtDateShort } from "@/lib/portfolio";
import { haptic } from "@/lib/haptics";
import type { PortfolioPoint } from "@/lib/types";

const W = 330;
const LANE = 30;
const LEFT = 18;
const RIGHT = 50;
const TOP = 14;

export function RankChart({ series }: { series: Record<UserId, PortfolioPoint[]> }) {
  const p3 = useP3();
  const samples = useMemo(() => computeRankSamples(series), [series]);
  const [focus, setFocus] = useState<UserId | null>(null);
  const [at, setAt] = useState<number | null>(null);
  if (samples.length < 3) return null;

  const latest = samples[samples.length - 1];
  const H = TOP + LANE * (latest.order.length - 1) + 14;
  const x = (i: number) => LEFT + ((W - LEFT - RIGHT) * i) / (samples.length - 1);
  const y = (place: number) => TOP + LANE * place;
  const shown = samples[at ?? samples.length - 1];

  // Flat at each sample, eased between them, so a pass reads as a clean cross.
  const pathFor = (id: UserId) =>
    samples
      .map((s, i) => {
        const py = y(s.order.indexOf(id));
        if (i === 0) return `M${x(0)},${py}`;
        const mid = (x(i - 1) + x(i)) / 2;
        return `C${mid},${y(samples[i - 1].order.indexOf(id))} ${mid},${py} ${x(i)},${py}`;
      })
      .join(" ");

  function pick(clientX: number, el: SVGSVGElement) {
    const rect = el.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * W;
    const i = Math.round(((vx - LEFT) / (W - LEFT - RIGHT)) * (samples.length - 1));
    const next = Math.min(samples.length - 1, Math.max(0, i));
    if (next !== at) {
      haptic("tick");
      setAt(next);
    }
  }

  return (
    <div className="px-4 mt-6">
      <h2 className="text-[15px] font-semibold text-ink-3 mb-2">The race so far</h2>
      <div className="rounded-2xl bg-card border border-hairline p-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full block select-none"
          role="img"
          aria-label={`Overall standings over time. Now: ${latest.order
            .map((id) => USERS[id].name)
            .join(", ")}.`}
          style={{ touchAction: "pan-y" }}
          onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
          onPointerMove={(e) => {
            if (e.buttons > 0) pick(e.clientX, e.currentTarget);
          }}
          onPointerUp={() => setAt(null)}
          onPointerCancel={() => setAt(null)}
          onPointerLeave={() => setAt(null)}
        >
          {latest.order.map((_, i) => (
            <text
              key={i}
              x={4}
              y={y(i) + 4}
              fontSize={11}
              fontWeight={600}
              fill="var(--chart-axis-label)"
            >
              {i + 1}
            </text>
          ))}
          {at != null && (
            <line
              x1={x(at)}
              x2={x(at)}
              y1={2}
              y2={H - 2}
              stroke="var(--chart-scrub-line)"
              strokeWidth={1}
            />
          )}
          {latest.order.map((id) => {
            const color = accentFor(USERS[id], p3);
            const place = shown.order.indexOf(id);
            return (
              <g
                key={id}
                opacity={focus == null || focus === id ? 1 : 0.2}
                style={{ transition: "opacity var(--dur-fade)" }}
              >
                <path
                  d={pathFor(id)}
                  fill="none"
                  stroke={color}
                  strokeWidth={focus === id ? 4 : 2.5}
                  strokeLinecap="round"
                />
                <circle cx={x(at ?? samples.length - 1)} cy={y(place)} r={4.5} fill={color} />
                <text
                  x={W - RIGHT + 10}
                  y={y(latest.order.indexOf(id)) + 4}
                  fontSize={12}
                  fontWeight={600}
                  fill={color}
                >
                  {USERS[id].name}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="flex justify-between text-[11px] text-ink-faint tabular-nums mt-1">
          <span>{fmtDateShort(samples[0].date)}</span>
          {at != null && (
            <span className="font-semibold text-ink-2">{fmtDateLong(shown.date)}</span>
          )}
          <span>{fmtDateShort(latest.date)}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {latest.order.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={focus === id}
              onClick={() => {
                haptic("tick");
                setFocus((f) => (f === id ? null : id));
              }}
              className={`press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[13px] font-medium ${
                focus === id ? "border-edge-strong bg-raised text-ink" : "border-hairline text-ink-muted"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: accentFor(USERS[id], p3) }}
              />
              {USERS[id].name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
