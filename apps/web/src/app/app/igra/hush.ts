// A double tap must not press what has just come under the finger: after a screen has changed, taps rest for a moment. One place for the whole game.
let until = 0, listening = false;
/** No tap counts for so many ms. */
export function hush(ms: number) {
  until = Math.max(until, Date.now() + ms);
  if (listening) return;
  listening = true;
  document.addEventListener("click", (e) => { if (Date.now() < until) { e.preventDefault(); e.stopPropagation(); } }, true);
}
