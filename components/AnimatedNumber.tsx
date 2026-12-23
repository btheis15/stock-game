"use client";

// Headline numbers that roll like an odometer: when the value changes, only
// the characters that changed slide out and in (up for a rise, down for a
// fall); everything else holds still. CSS does the motion (.digit-roll in
// globals.css), so an update is one render, not one per frame.
//
//   1. `animate={false}` MUST be passed while a scrub is active — a scrub is
//      frame-locked to the finger, so values render as plain text (§6).
//   2. `freshKey` (the snapshot's generatedAt) marks where a change came
//      from. When it changes along with the value, new prices arrived, and
//      the number flashes green or red. A range switch changes the value but
//      not the key, so it rolls without the flash.
//   3. Reduce Motion: plain text, no roll.
import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

const SETTLE_MS = 700;

export function AnimatedNumber({
  value,
  format,
  animate = true,
  freshKey,
}: {
  value: number;
  format: (n: number) => string;
  animate?: boolean;
  freshKey?: string;
}) {
  const reduced = useReducedMotion();
  const live = animate && !reduced;
  const text = format(value);
  const [s, setS] = useState({
    text,
    value,
    freshKey,
    prev: null as string | null,
    up: true,
    fresh: false,
    n: 0,
  });

  // Derived during render (not in an effect) so the new number and its roll
  // land in the same paint.
  if (s.text !== text || s.freshKey !== freshKey) {
    const changed = s.text !== text;
    setS({
      text,
      value,
      freshKey,
      prev: live && changed ? s.text : null,
      up: value >= s.value,
      fresh: changed && s.freshKey !== freshKey,
      n: s.n + 1,
    });
  }

  useEffect(() => {
    if (s.prev == null) return;
    const id = window.setTimeout(
      () => setS((cur) => (cur.n === s.n ? { ...cur, prev: null, fresh: false } : cur)),
      SETTLE_MS
    );
    return () => window.clearTimeout(id);
  }, [s.n, s.prev]);

  if (!live || s.prev == null || s.text !== text) {
    return <span className="tabular-nums">{text}</span>;
  }

  // Align from the right: "$9,999" → "$10,000" should roll the ones digit
  // against the ones digit.
  const chars = [...text];
  const prev = [...s.prev];
  const shift = prev.length - chars.length;
  return (
    <span
      className={`tabular-nums whitespace-nowrap${
        s.fresh ? (s.up ? " value-flash-up" : " value-flash-down") : ""
      }`}
    >
      {chars.map((c, i) => {
        const before = prev[i + shift] ?? "";
        if (before === c) return c;
        return (
          <span key={`${s.n}-${i}`} className={`digit-roll${s.up ? "" : " is-down"}`}>
            <span className="digit-in">{c}</span>
            <span className="digit-out" aria-hidden data-char={before} />
          </span>
        );
      })}
    </span>
  );
}
