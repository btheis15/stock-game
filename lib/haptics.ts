// One place for touch feedback, so every control in the app speaks the same
// small vocabulary:
//
//   tick    — a selection changed (range tab, filter, tab bar, scrub crossing)
//   medium  — a gesture armed ("let go now")
//   success — something finished or somebody won
//
// Android/Chrome uses navigator.vibrate. iOS Safari has never shipped it; the
// only route there is that toggling an <input type="checkbox" switch> plays
// the system tick (iOS 17.4+). Apple reportedly closed the programmatic
// version of that in iOS 26.5, and there's no way to detect it from script —
// so haptics are strictly an extra. Never make one the only sign that
// something happened; pair it with something visible.

export type Haptic = "tick" | "medium" | "success";

const VIBRATE: Record<Haptic, number | number[]> = {
  tick: 8,
  medium: 18,
  success: [12, 60, 24],
};
// iOS gives one fixed-strength tick, so patterns are spelled as delays.
const IOS_TICKS: Record<Haptic, number[]> = {
  tick: [0],
  medium: [0],
  success: [0, 110],
};
// Fast scrubs can cross a line many times a second; more than this is a buzz.
const MIN_GAP_MS = 45;

let switchLabel: HTMLLabelElement | null = null;
let lastAt = 0;

function iosTick() {
  if (!switchLabel) {
    const label = document.createElement("label");
    label.ariaHidden = "true";
    label.style.display = "none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    label.appendChild(input);
    document.head.appendChild(label);
    switchLabel = label;
  }
  switchLabel.click();
}

export function haptic(kind: Haptic = "tick") {
  if (typeof window === "undefined") return;
  const now = performance.now();
  if (now - lastAt < MIN_GAP_MS) return;
  lastAt = now;
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(VIBRATE[kind]);
    return;
  }
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  for (const delay of IOS_TICKS[kind]) {
    if (delay === 0) iosTick();
    else window.setTimeout(iosTick, delay);
  }
}
