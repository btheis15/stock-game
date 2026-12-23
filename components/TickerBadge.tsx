import { USERS, type UserId } from "@/lib/picks";

/**
 * The square symbol tile that leads every stock row. Text shrinks with symbol
 * length so five-letter tickers fit; `owners` adds a thin strip in each
 * holder's color along the bottom edge.
 */
export function TickerBadge({
  ticker,
  owners = [],
}: {
  ticker: string;
  owners?: UserId[];
}) {
  const label = ticker.replace(/^\^/, "");
  const fontSize = label.length <= 3 ? 12 : label.length === 4 ? 11 : 9.5;
  return (
    <div
      aria-hidden
      className="relative w-10 h-10 rounded-xl bg-raised shrink-0 flex items-center justify-center overflow-hidden font-bold tracking-tight text-ink-2"
      style={{ fontSize }}
    >
      {label}
      {owners.length > 0 && (
        <span className="absolute inset-x-0 bottom-0 h-[3px] flex">
          {owners.map((id) => (
            <span
              key={id}
              className="flex-1"
              style={{ backgroundColor: USERS[id].color }}
            />
          ))}
        </span>
      )}
    </div>
  );
}
