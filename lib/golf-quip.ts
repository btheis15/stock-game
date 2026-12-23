import { USERS } from "@/lib/picks";

// The one-liner on Compare's season strip: who's buying the golf, in a tone
// that fits how the bet is going. Every other day it's the plain version; the
// days between get a joke. Picked by day number, so it holds still all day and
// everyone in the group sees the same one.
//
// Keep lines under ~30 characters: they share one phone-width row with
// "Year 1 ends in 44 days."

type Line = (loser: string, winner: string) => string;

const TIED = ["Too close to call.", "Might have to split the tab.", "Somebody blink."];

const CLOSE: { plain: Line; jokes: Line[] } = {
  plain: (l) => `${l}'s buying, but barely.`,
  jokes: [
    () => "Don't book the tee time yet.",
    (_, w) => `${w}, don't get comfortable.`,
    (l) => `${l}'s one good day away.`,
  ],
};

const CLEAR: { plain: Line; jokes: Line[] } = {
  plain: (l) => `Looks like ${l}'s buying.`,
  jokes: [
    (l) => `${l} should start saving.`,
    (_, w) => `${w}'s picking the course.`,
    (l) => `${l}'s wallet is nervous.`,
  ],
};

const BLOWOUT: { plain: Line; jokes: Line[] } = {
  plain: CLEAR.plain,
  jokes: [
    (_, w) => `${w} wants Pebble Beach.`,
    (l) => `${l} needs a miracle.`,
    (l) => `${l} needs a second job.`,
    (_, w) => `${w}'s ordering the lobster.`,
  ],
};

const FINAL_STRETCH: { plain: Line; jokes: Line[] } = {
  plain: CLEAR.plain,
  jokes: [
    (l) => `${l}, find your wallet.`,
    (l) => `Tick tock, ${l}.`,
    (_, w) => `${w}'s already stretching.`,
  ],
};

/** `brianPct` / `kevinPct` are total returns since game start (0.12 = +12%). */
export function golfQuip(
  brianPct: number,
  kevinPct: number,
  day: number,
  daysLeft: number
): string {
  const gap = Math.abs(brianPct - kevinPct);
  const turn = Math.floor(day / 2);
  if (gap < 0.005) return TIED[turn % TIED.length];

  const brianLosing = brianPct < kevinPct;
  const loser = USERS[brianLosing ? "brian" : "kevin"].name;
  const winner = USERS[brianLosing ? "kevin" : "brian"].name;
  // Close beats the final stretch: "find your wallet" isn't fair at 2 points.
  const mood =
    gap < 0.05 ? CLOSE : daysLeft <= 14 ? FINAL_STRETCH : gap < 0.25 ? CLEAR : BLOWOUT;
  const line = day % 2 === 0 ? mood.jokes[turn % mood.jokes.length] : mood.plain;
  return line(loser, winner);
}
