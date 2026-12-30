// Reads a long list a page at a time, so a report over a month (or a year) of checks never holds them all in memory at
// once. On 29.12.2026 «Дашборд» read every check of the month, three times side by side and each line with its whole
// product, and took the live server (512 MB) down whenever the owner opened it — tills included.
//
//   for await (const page of inPages((at) => prisma.sale.findMany({ where, select: { id: true, … }, ...at }))) …
//
// `id` must be selected. Rows come in id order; pass `orderBy` (ending in id) when the order matters.
export interface PageArgs<O> {
  take: number;
  orderBy: O;
  cursor?: { id: string };
  skip?: number;
}

export async function* inPages<T extends { id: string }, O = { id: "asc" }>(
  read: (at: PageArgs<O>) => Promise<T[]>,
  { size = 1000, orderBy = { id: "asc" } as O }: { size?: number; orderBy?: O } = {},
): AsyncGenerator<T[]> {
  let last: string | null = null;
  for (;;) {
    const page: T[] = await read({ take: size, orderBy, ...(last ? { cursor: { id: last }, skip: 1 } : {}) });
    if (page.length > 0) yield page;
    if (page.length < size) return;
    last = page[page.length - 1].id;
  }
}
