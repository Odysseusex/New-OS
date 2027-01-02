// What stands in front of what. A is behind B when A's square ends before B's begins on either axis; only things whose
// left-right ranges overlap are compared. For separate squares such an order always exists, so no cycle can appear.

export interface Box { i0: number; j0: number; i1: number; j1: number; l: number; r: number; key: number; deg: number; out: Box[] }

const EPS = 1e-4;
const heap: Box[] = [];

function push(x: Box) {
  let i = heap.push(x) - 1;
  while (i) {
    const p = (i - 1) >> 1;
    if (heap[p].key <= heap[i].key) break;
    const t = heap[p]; heap[p] = heap[i]; heap[i] = t;
    i = p;
  }
}
function pop(): Box {
  const top = heap[0], x = heap.pop()!;
  if (heap.length) {
    heap[0] = x;
    for (let i = 0, c = 1; c < heap.length; c = 2 * i + 1) {
      if (c + 1 < heap.length && heap[c + 1].key < heap[c].key) c++;
      if (heap[i].key <= heap[c].key) break;
      const t = heap[c]; heap[c] = heap[i]; heap[i] = t;
      i = c;
    }
  }
  return top;
}

/** Sorts `list` (reordered in place while working) into `into`, farthest first. */
export function sort<T extends Box>(list: T[], into: T[]): T[] {
  into.length = 0;
  const n = list.length;
  for (let k = 0; k < n; k++) {
    const a = list[k];
    a.deg = 0; a.out.length = 0; a.l = a.i0 - a.j1; a.r = a.i1 - a.j0; a.key = a.i0 + a.i1 + a.j0 + a.j1;
  }
  list.sort((a, b) => a.l - b.l);
  for (let k = 0; k < n; k++) {
    const a = list[k];
    for (let m = k + 1; m < n; m++) {
      const b = list[m];
      if (b.l >= a.r - EPS) break;
      if (a.i1 <= b.i0 + EPS || a.j1 <= b.j0 + EPS) { a.out.push(b); b.deg++; }
      else if (b.i1 <= a.i0 + EPS || b.j1 <= a.j0 + EPS) { b.out.push(a); a.deg++; }
    }
  }
  heap.length = 0;
  for (let k = 0; k < n; k++) if (!list[k].deg) push(list[k]);
  while (heap.length) {
    const a = pop();
    into.push(a as T);
    for (const b of a.out) if (!--b.deg) push(b);
  }
  // overlapping squares (a walker inside a yard) may leave a loop: the rest goes by its middle
  if (into.length < n) into.push(...list.filter((a) => a.deg > 0).sort((a, b) => a.key - b.key));
  return into;
}
