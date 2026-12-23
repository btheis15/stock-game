import { USERS } from "@/lib/picks";

// The one-liner on Compare's season strip: who's buying the golf, in a tone
// that fits how the bet is going. A new line every day, walking each list in
// order so nothing repeats until the whole list has been used. Picked by day
// number, so it holds still all day and everyone in the group sees the same one.
//
// Keep lines under ~30 characters: they share one phone-width row with
// "Year 1 ends in 44 days." Neighbors in a list run on consecutive days, so
// keep similar jokes apart. {L} is whoever's buying, {W} is whoever isn't.

export const GOLF_QUIPS = {
  tied: [
    "Too close to call.",
    "Might have to split the tab.",
    "Somebody blink.",
    "Nobody's buying. Yet.",
    "Flip a coin?",
    "All square.",
    "Dead heat on the back nine.",
    "Both wallets are sweating.",
    "Going to a playoff.",
    "Rock, paper, scissors?",
    "One tick decides it.",
    "Separate checks, please.",
  ],
  close: [
    "{L}'s buying, but barely.",
    "Don't book the tee time yet.",
    "{W}, don't get comfortable.",
    "{L}'s one good day away.",
    "Anyone's round.",
    "{W} leads by a gimme.",
    "{L} can smell free golf.",
    "Still a two-horse race.",
    "{W} hears footsteps.",
    "{L}'s buying, for now.",
    "This one's going to 18.",
    "{L}'s within a chip shot.",
    "{W} shouldn't gloat yet.",
    "It's a one-putt game.",
    "{L} hasn't paid up yet.",
    "{W}'s lead is a bit wobbly.",
    "Keep both wallets handy.",
    "{L} wants a mulligan.",
    "One bad Monday flips this.",
    "{W} by a nose.",
    "{L}'s lurking.",
    "Nobody relax.",
    "{W}'s up, just don't jinx it.",
    "{L} likes these odds.",
  ],
  clear: [
    "Looks like {L}'s buying.",
    "{L} should start saving.",
    "{W}'s picking the course.",
    "{L}'s wallet is nervous.",
    "{W} is eyeing the back nine.",
    "{L}'s in the rough.",
    "Cart's on {L}, too.",
    "{W} likes the view up here.",
    "{L} needs a birdie or three.",
    "{W} just bought new balls.",
    "{L} is checking the couch.",
    "Advantage, {W}.",
    "{L}'s laying up again.",
    "{W} says take your time.",
    "{L}, got a coupon?",
    "{W}'s on a victory lap.",
    "{L} found the bunker.",
    "{W} takes cash or Venmo.",
    "{L} wants twilight rates.",
    "{W}'s on cruise control.",
    "{L} could use a hot streak.",
    "Snacks are on {L} as well.",
    "{W} forgot how to lose.",
    "{L} is due for a comeback.",
  ],
  blowout: [
    "{W} wants Pebble Beach.",
    "{L} needs a miracle.",
    "{W}'s ordering the lobster.",
    "{L} needs a second job.",
    "{W} wants a caddie.",
    "{L} is ten over par.",
    "Is there a mercy rule?",
    "{L}'s hiding the wallet.",
    "{W} wants the nice cart.",
    "{L}'s ball is in the lake.",
    "{W} could nap till February.",
    "Thoughts and prayers, {L}.",
    "{W}'s adding a steak dinner.",
    "{L} wants to try bowling.",
    "{W} can't even see {L}.",
    "{L}'s selling the clubs.",
    "{W} is bringing friends.",
    "{L} needs a payment plan.",
    "{W} wants a spa day after.",
    "{L} suggests mini golf.",
    "{W}'s speech is written.",
    "{L} is out of mulligans.",
    "Someone check on {L}.",
    "{W} says it's just business.",
    "{L} blames the wind.",
    "{W} wants it in writing.",
  ],
  finalStretch: [
    "{L}, find your wallet.",
    "Tick tock, {L}.",
    "{W}'s already stretching.",
    "{L}, check your balance.",
    "{W} is picking out a polo.",
    "Last call, {L}.",
    "{W} can taste the free golf.",
    "{L}, got any excuses?",
    "Book it. {L}'s paying.",
    "{W}'s shining the clubs.",
    "{L} is on the 18th green.",
    "{W} picked the course.",
    "{L} is asking for overtime.",
    "Warm up the cart for {W}.",
    "{L}, it's been an honor.",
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
  const q = GOLF_QUIPS;
  // Close beats the final stretch: "find your wallet" isn't fair at 2 points.
  const lines =
    gap < 0.005
      ? q.tied
      : gap < 0.05
        ? q.close
        : daysLeft <= 14
          ? q.finalStretch
          : gap < 0.25
            ? q.clear
            : // Everything that's true of a clear lead is true of a blowout.
              [...q.blowout, ...q.clear];
  const brianLosing = brianPct < kevinPct;
  const loser = USERS[brianLosing ? "brian" : "kevin"].name;
  const winner = USERS[brianLosing ? "kevin" : "brian"].name;
  return lines[day % lines.length].replaceAll("{L}", loser).replaceAll("{W}", winner);
}
