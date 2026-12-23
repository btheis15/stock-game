"use client";

import { haptic } from "@/lib/haptics";

/** Small pill switch for two to four mutually exclusive views. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Accessible name for the group. */
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 rounded-full bg-card border border-hairline p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => {
            if (o.value === value) return;
            haptic("tick");
            onChange(o.value);
          }}
          className={`press whitespace-nowrap px-3 py-1.5 rounded-full text-[13px] font-semibold ${
            o.value === value ? "bg-zinc-100 text-zinc-900" : "text-ink-muted"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
