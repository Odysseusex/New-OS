// Between the page's first moment and the map: pictures asked for before the scripts came, and the sky that hides the town until it is ready.

type Early = Record<string, Promise<Response> | undefined>;
/** A picture's answer, the one already on its way if the page has asked for it. */
export function get(url: string, far = false): Promise<Response> {
  const e = (window as unknown as { __tnEarly?: Early }).__tnEarly, p = e?.[url];
  if (p) { e[url] = undefined; return p.then((r) => (r.ok ? r : fetch(url)), () => fetch(url)); }
  return fetch(url, { priority: far ? "low" : "high" } as RequestInit);
}

let open = false, waiting: (() => void)[] = [];
/** When the whole first view stands: only then may anything else be fetched beforehand. */
export const townShown = (): Promise<void> => (open ? Promise.resolve() : new Promise((go) => { waiting.push(go); }));

/** on: clouds over everything; off: they go apart; gone. */
export function sky(to: "on" | "off" | "gone") {
  document.documentElement.dataset.sky = to;
  if (to !== "on") window.setTimeout(townIn, 9000);
}
function townIn() {
  open = true;
  waiting.forEach((f) => f());
  waiting = [];
}
/** How much of the town is here, 0..1. */
export function skyBar(q: number) {
  if (q >= 1) townIn();
  const u = document.querySelector<HTMLElement>(".tn-sky u");
  if (!u) return;
  const k = Math.max(Number(u.dataset.q ?? 0), 0.3 + 0.7 * q);
  u.dataset.q = String(k);
  u.style.setProperty("--q", String(k));
}
