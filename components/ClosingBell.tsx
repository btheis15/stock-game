"use client";

// Closing bell: the day as a short, swipeable story — who won, the best and
// worst pick, who changed places, and the overall standings, with a share
// image at the end. Everything is derived from what Compare already holds.
// While the market's open it reads "Today so far" instead of claiming a result.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Sheet } from "./Sheet";
import { BellIcon, ChevronRightIcon, CrownIcon, ShareIcon, TrendDownIcon, TrendUpIcon } from "./Icons";
import { TICKER_NAMES, USERS, USER_LIST, type UserId } from "@/lib/picks";
import { accentFor, useP3 } from "@/lib/color";
import { fmtDateLong, fmtPct, fmtSignedUSD, fmtUSD, getMarketSessionState } from "@/lib/portfolio";
import { haptic } from "@/lib/haptics";
import { CANVAS_FONT, shareCanvas } from "@/lib/share-image";
import type { PortfolioPoint, RangeAnalysis, RangeMover } from "@/lib/types";

interface Standing {
  id: UserId;
  value: number;
  dayPct: number;
  dayDollars: number;
  /** Overall places gained today. */
  moved: number;
}

interface Recap {
  date: string;
  standings: Standing[];
  dayWinner: Standing;
  best: RangeMover | null;
  worst: RangeMover | null;
}

export function buildRecap(
  date: string,
  intraday: Record<UserId, { points: PortfolioPoint[]; previousClose: number }>,
  day: RangeAnalysis
): Recap | null {
  const now = USER_LIST.map((u) => {
    const { points, previousClose } = intraday[u.id];
    return { id: u.id, before: previousClose, value: points[points.length - 1]?.value ?? 0 };
  });
  if (now.some((n) => n.value === 0 || n.before === 0)) return null;
  const before = [...now].sort((a, b) => b.before - a.before).map((n) => n.id);
  const standings = [...now]
    .sort((a, b) => b.value - a.value)
    .map((n, i) => ({
      id: n.id,
      value: n.value,
      dayPct: n.value / n.before - 1,
      dayDollars: n.value - n.before,
      moved: before.indexOf(n.id) - i,
    }));
  return {
    date,
    standings,
    dayWinner: [...standings].sort((a, b) => b.dayPct - a.dayPct)[0],
    best: day.topGainers[0]?.pct > 0 ? day.topGainers[0] : null,
    worst: day.topLosers[0]?.pct < 0 ? day.topLosers[0] : null,
  };
}

const gainColor = (n: number) => (n >= 0 ? "var(--gain)" : "var(--loss)");

function drawRecap(r: Recap, title: string): HTMLCanvasElement {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const text = (
    s: string,
    x: number,
    y: number,
    px: number,
    color: string,
    weight = 600,
    align: CanvasTextAlign = "left"
  ) => {
    ctx.font = CANVAS_FONT(px, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  };
  const pctColor = (n: number) => (n >= 0 ? "#00C805" : "#FF453A");

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const winner = USERS[r.dayWinner.id];
  text(`Stock Game, ${fmtDateLong(r.date)}`, 72, 110, 32, "#a1a1aa", 500);
  text(title, 72, 178, 60, "#fff", 700);

  text(r.dayWinner.dayPct >= 0 ? "Won the day" : "Held up best", 72, 290, 32, "#a1a1aa", 500);
  text(winner.name, 72, 372, 80, winner.color, 700);
  text(fmtPct(r.dayWinner.dayPct), W - 72, 372, 80, pctColor(r.dayWinner.dayPct), 700, "right");

  let y = 480;
  for (const [label, m] of [
    ["Best pick", r.best],
    ["Worst pick", r.worst],
  ] as const) {
    if (!m) continue;
    text(label, 72, y, 32, "#a1a1aa", 500);
    text(`${m.ticker} (${USERS[m.ownerId].name})`, 330, y, 36, "#fff");
    text(fmtPct(m.pct), W - 72, y, 36, pctColor(m.pct), 600, "right");
    y += 66;
  }

  y = Math.max(y + 60, 690);
  text("Overall standings", 72, y, 32, "#a1a1aa", 500);
  r.standings.forEach((s, i) => {
    const row = y + 88 + i * 92;
    text(String(i + 1), 72, row, 42, "#71717a");
    text(USERS[s.id].name, 140, row, 46, USERS[s.id].color, 700);
    if (s.moved !== 0) {
      text(
        `${s.moved > 0 ? "▲" : "▼"} ${Math.abs(s.moved)}`,
        400,
        row,
        32,
        pctColor(s.moved)
      );
    }
    text(fmtUSD(s.value, 0), W - 72, row, 46, "#fff", 600, "right");
  });
  return canvas;
}

function Slide({
  kicker,
  color,
  icon,
  children,
}: {
  kicker: string;
  color: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className="w-full rounded-3xl p-6 flex flex-col min-h-[340px]"
      style={{
        backgroundImage: `linear-gradient(160deg, color-mix(in srgb, ${color} 26%, transparent), color-mix(in srgb, ${color} 6%, transparent) 70%)`,
      }}
    >
      <div className="flex items-center gap-2 text-[15px] font-semibold" style={{ color }}>
        {icon}
        {kicker}
      </div>
      <div className="flex-1 flex flex-col justify-end">{children}</div>
    </section>
  );
}

function PickSlide({ mover, best }: { mover: RangeMover; best: boolean }) {
  const p3 = useP3();
  const owner = USERS[mover.ownerId];
  return (
    <Slide
      kicker={best ? "Best pick" : "Worst pick"}
      color={best ? "var(--gain)" : "var(--loss)"}
      icon={best ? <TrendUpIcon className="w-5 h-5" /> : <TrendDownIcon className="w-5 h-5" />}
    >
      <div className="text-[34px] leading-tight font-bold text-ink">{mover.ticker}</div>
      <div className="text-[15px] text-ink-muted">{TICKER_NAMES[mover.ticker] ?? mover.ticker}</div>
      <div
        className="mt-3 text-[34px] leading-tight font-bold tabular-nums"
        style={{ color: gainColor(mover.pct) }}
      >
        {fmtPct(mover.pct)}
      </div>
      <div className="mt-1 text-[15px] text-ink-2 tabular-nums">
        {fmtSignedUSD(mover.dollars, 0)} for{" "}
        <span className="font-semibold" style={{ color: accentFor(owner, p3) }}>
          {owner.name}
        </span>
      </div>
    </Slide>
  );
}

export function ClosingBell({ recap }: { recap: Recap | null }) {
  const p3 = useP3();
  const recapDate = recap?.date;
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  // Client-only: the server's clock and the viewer's can straddle the close.
  const [closed, setClosed] = useState(false);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const read = () => {
      const state = getMarketSessionState();
      const todayET = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
      // Before today's first bar lands the recap is still the last session's,
      // so it's a finished day whatever the clock says.
      setClosed(state === "closed" || state === "afterhours" || recapDate !== todayET);
    };
    read();
    const id = window.setInterval(read, 60_000);
    return () => window.clearInterval(id);
  }, [recapDate]);

  if (!recap) return null;
  const title = closed ? "Closing bell" : "Today so far";
  const winner = USERS[recap.dayWinner.id];
  const winnerColor = accentFor(winner, p3);
  const movedUp = recap.standings.filter((s) => s.moved > 0);

  const slides: ReactNode[] = [
    <Slide
      key="winner"
      kicker={recap.dayWinner.dayPct >= 0 ? (closed ? "Won the day" : "Winning the day") : "Holding up best"}
      color={winnerColor}
      icon={<CrownIcon className="w-5 h-5" />}
    >
      <div className="text-[34px] leading-tight font-bold text-ink">{winner.name}</div>
      <div
        className="text-[34px] leading-tight font-bold tabular-nums"
        style={{ color: gainColor(recap.dayWinner.dayPct) }}
      >
        {fmtPct(recap.dayWinner.dayPct)}
      </div>
      <div className="mt-1 text-[15px] text-ink-2 tabular-nums">
        {fmtSignedUSD(recap.dayWinner.dayDollars, 0)} on the day
      </div>
    </Slide>,
    recap.best && <PickSlide key="best" mover={recap.best} best />,
    recap.worst && <PickSlide key="worst" mover={recap.worst} best={false} />,
    <Slide
      key="standings"
      kicker="Overall standings"
      color={accentFor(USERS[recap.standings[0].id], p3)}
      icon={<BellIcon className="w-5 h-5" />}
    >
      <div className="text-[15px] text-ink-2 mb-3">
        {movedUp.length === 0
          ? "Nobody changed places."
          : `${movedUp.map((s) => USERS[s.id].name).join(" and ")} moved up.`}
      </div>
      <ol className="space-y-2.5">
        {recap.standings.map((s, i) => (
          <li key={s.id} className="flex items-center gap-3 text-[15px]">
            <span className="w-4 text-ink-faint tabular-nums">{i + 1}</span>
            <span className="font-semibold" style={{ color: accentFor(USERS[s.id], p3) }}>
              {USERS[s.id].name}
            </span>
            {s.moved !== 0 && (
              <span className="text-[13px] tabular-nums" style={{ color: gainColor(s.moved) }}>
                {s.moved > 0 ? "▲" : "▼"} {Math.abs(s.moved)}
              </span>
            )}
            <span className="ml-auto font-semibold text-ink tabular-nums">
              {fmtUSD(s.value, 0)}
            </span>
          </li>
        ))}
      </ol>
    </Slide>,
  ].filter(Boolean);

  const last = index >= slides.length - 1;
  const share = () => shareCanvas(drawRecap(recap, title), "stock-game-recap.png", title);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptic("tick");
          setIndex(0);
          setOpen(true);
        }}
        className="press mx-4 mt-2 w-[calc(100%-2rem)] flex items-center gap-3 rounded-2xl border border-hairline bg-card px-4 py-3 text-left"
      >
        <span
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{
            color: winnerColor,
            backgroundColor: `color-mix(in srgb, ${winnerColor} 16%, transparent)`,
          }}
        >
          <BellIcon className="w-[18px] h-[18px]" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-ink">{title}</span>
          <span className="block text-[13px] text-ink-faint truncate">
            {winner.name} {closed ? "had" : "has"} the best day, {fmtPct(recap.dayWinner.dayPct)}
          </span>
        </span>
        <ChevronRightIcon className="w-4 h-4 text-ink-faint" />
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        eyebrow={fmtDateLong(recap.date)}
        title={title}
        footer={
          <div className="px-5 pt-3 pb-4 border-t border-hairline">
            <button
              type="button"
              className="press w-full rounded-full bg-white text-black py-3 text-[15px] font-semibold inline-flex items-center justify-center gap-2"
              onClick={() => {
                haptic("tick");
                if (last) void share();
                else {
                  const el = rail.current;
                  el?.scrollTo({ left: (index + 1) * el.clientWidth, behavior: "smooth" });
                }
              }}
            >
              {last ? (
                <>
                  <ShareIcon /> Share recap
                </>
              ) : (
                "Next"
              )}
            </button>
          </div>
        }
      >
        <div className="flex gap-1 mb-3" aria-hidden>
          {slides.map((_, i) => (
            <span
              key={i}
              className={`h-[3px] flex-1 rounded-full transition-colors ${
                i <= index ? "bg-ghost" : "bg-raised"
              }`}
            />
          ))}
        </div>
        <div
          ref={rail}
          className="snap-rail -mx-5"
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / el.clientWidth);
            if (i !== index) {
              haptic("tick");
              setIndex(i);
            }
          }}
        >
          {slides.map((s, i) => (
            <div key={i} className="w-full px-5 flex">
              {s}
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}
