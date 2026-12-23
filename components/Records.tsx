"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import type { PlayerRecord } from "@/lib/rank-history";
import { USERS, type UserId } from "@/lib/picks";
import { accentFor, useP3 } from "@/lib/color";
import { CrownIcon, ReboundIcon, TrendUpIcon } from "./Icons";

const ICONS: Record<PlayerRecord["kind"], ComponentType<{ className?: string }>> = {
  reign: CrownIcon,
  bestDay: TrendUpIcon,
  comeback: ReboundIcon,
};

function Medal({ record, color }: { record: PlayerRecord; color: string }) {
  const Icon = ICONS[record.kind];
  return (
    <span
      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <Icon className="w-[18px] h-[18px]" />
    </span>
  );
}

/** Compare: every season record and who holds it. */
export function SeasonRecords({ records }: { records: PlayerRecord[] }) {
  const p3 = useP3();
  if (records.length === 0) return null;
  return (
    <div className="px-4 mt-6">
      <h2 className="text-[15px] font-semibold text-ink-3 mb-2">Season records</h2>
      <div className="rounded-2xl bg-card border border-hairline divide-y divide-hairline overflow-hidden">
        {records.map((r) => (
          <Link
            key={r.kind}
            href={`/portfolio/${r.holder}`}
            className="press flex items-center gap-3 px-4 py-3 active:bg-pressed"
          >
            <Medal record={r} color={accentFor(USERS[r.holder], p3)} />
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-semibold text-ink">{r.title}</span>
              <span className="block text-[13px] text-ink-faint tabular-nums">{r.detail}</span>
            </span>
            <span
              className="text-[15px] font-semibold"
              style={{ color: accentFor(USERS[r.holder], p3) }}
            >
              {USERS[r.holder].name}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Portfolio page: only the records this player holds. */
export function PlayerBadges({
  records,
  userId,
}: {
  records: PlayerRecord[];
  userId: UserId;
}) {
  const p3 = useP3();
  const held = records.filter((r) => r.holder === userId);
  if (held.length === 0) return null;
  return (
    <div className="px-4 mt-3 flex gap-2 overflow-x-auto snap-rail">
      {held.map((r) => (
        <div
          key={r.kind}
          className="flex items-center gap-2.5 rounded-2xl bg-card border border-hairline pl-2.5 pr-4 py-2"
        >
          <Medal record={r} color={accentFor(USERS[userId], p3)} />
          <div>
            <div className="text-[13px] font-semibold text-ink">{r.title}</div>
            <div className="text-[11px] text-ink-faint tabular-nums">{r.detail}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
