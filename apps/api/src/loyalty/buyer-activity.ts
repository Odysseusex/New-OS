import { Prisma } from "@prisma/client";
import { LoyaltyConsentPurpose } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";

// What each buyer did over a period, added up BY THE DATABASE: the CRM needs a
// year of purchase days and sums for everybody, never the checks themselves
// (reading them one by one took seconds on every opening of «Сегодня»).
// Money is ours only — consignment goods and returns taken off, a basket made
// only of consignment goods is not one of our sales — like `ownAmount`.

const DAY = 86_400_000;
const MAX_MERGE_HOPS = 10;

export interface BuyerActivity {
  // Local midnight (ms) of every purchase day, oldest first.
  days: number[];
  lastAt: Date;
  spend: number;
  // Purchases inside `recent` alone (null = none): the RFM year, up to «now».
  recent: { visits: number; spend: number; lastAt: Date } | null;
  // Spend inside the bonus-level window.
  tierSpend: number;
}

export interface ActivityQuery {
  // A local midnight; days are counted from it (Kazakhstan has no clock changes).
  since: Date;
  now: Date;
  recentFrom?: Date;
  tierFrom?: Date;
}

type Row = {
  buyer: string;
  days: number[];
  lastAt: Date;
  spend: number;
  recentVisits: number;
  recentSpend: number;
  recentLastAt: Date | null;
  tierSpend: number;
};

// Columns hold UTC without a zone; a Date arrives with one, and a bare cast would read it on
// the database's own clock.
const utc = (at: Date) => Prisma.sql`(${at}::timestamptz AT TIME ZONE 'UTC')`;

const BUYER_COLUMN = { member: Prisma.sql`s."loyaltyMemberId"`, customer: Prisma.sql`s."customerId"` };

// In the order of the first purchase, so equal cards always stand in the same order.
export async function buyerActivity(prisma: PrismaService, organizationId: string, buyer: keyof typeof BUYER_COLUMN, q: ActivityQuery): Promise<Map<string, BuyerActivity>> {
  const column = BUYER_COLUMN[buyer];
  const recentFrom = q.recentFrom ?? q.since;
  const tierFrom = q.tierFrom ?? q.since;
  const rows = await prisma.$queryRaw<Row[]>`
    WITH refunds AS (
      SELECT "saleId", sum("totalAmount" - "consignmentAmount") AS amount
      FROM sale_returns WHERE "organizationId" = ${organizationId} GROUP BY "saleId"
    ), own AS (
      SELECT ${column} AS buyer, s."soldAt" AS at,
        s."totalAmount" - s."consignmentAmount" - coalesce(r.amount, 0) AS net,
        floor(extract(epoch FROM s."soldAt" - ${utc(q.since)}) / 86400)::int AS day
      FROM sales s LEFT JOIN refunds r ON r."saleId" = s.id
      WHERE s."organizationId" = ${organizationId} AND ${column} IS NOT NULL
        AND s."soldAt" >= ${utc(q.since)} AND s."totalAmount" > s."consignmentAmount"
    )
    SELECT buyer,
      array_agg(DISTINCT day ORDER BY day) AS days,
      max(at) AS "lastAt",
      sum(net)::float8 AS spend,
      (count(*) FILTER (WHERE at >= ${utc(recentFrom)} AND at <= ${utc(q.now)}))::int AS "recentVisits",
      coalesce(sum(net) FILTER (WHERE at >= ${utc(recentFrom)} AND at <= ${utc(q.now)}), 0)::float8 AS "recentSpend",
      max(at) FILTER (WHERE at >= ${utc(recentFrom)} AND at <= ${utc(q.now)}) AS "recentLastAt",
      coalesce(sum(net) FILTER (WHERE at >= ${utc(tierFrom)} AND at <= ${utc(q.now)}), 0)::float8 AS "tierSpend"
    FROM own GROUP BY buyer ORDER BY min(at), buyer`;
  const start = q.since.getTime();
  return new Map(
    rows.map((r) => [
      r.buyer,
      {
        days: r.days.map((d) => start + d * DAY),
        lastAt: r.lastAt,
        spend: r.spend,
        recent: r.recentLastAt ? { visits: r.recentVisits, spend: r.recentSpend, lastAt: r.recentLastAt } : null,
        tierSpend: r.tierSpend,
      },
    ]),
  );
}

const later = (a: Date, b: Date) => (a > b ? a : b);

// A merged duplicate's purchases count for the record it was merged into.
export function foldMerged(activity: Map<string, BuyerActivity>, finalId: (id: string) => string): Map<string, BuyerActivity> {
  const out = new Map<string, BuyerActivity>();
  for (const [id, a] of activity) {
    const key = finalId(id);
    const b = out.get(key);
    if (!b) {
      out.set(key, a);
      continue;
    }
    out.set(key, {
      days: [...new Set([...a.days, ...b.days])].sort((x, y) => x - y),
      lastAt: later(a.lastAt, b.lastAt),
      spend: a.spend + b.spend,
      recent:
        a.recent && b.recent
          ? { visits: a.recent.visits + b.recent.visits, spend: a.recent.spend + b.recent.spend, lastAt: later(a.recent.lastAt, b.recent.lastAt) }
          : (a.recent ?? b.recent),
      tierSpend: a.tierSpend + b.tierSpend,
    });
  }
  return out;
}

export function mergeResolver(byId: Map<string, { mergedIntoId: string | null }>) {
  return (id: string) => {
    let current = id;
    for (let hop = 0; hop < MAX_MERGE_HOPS; hop += 1) {
      const next = byId.get(current)?.mergedIntoId;
      if (!next) break;
      current = next;
    }
    return current;
  };
}

// What each buyer takes, over their latest `perBuyer` own purchases: per product, on how
// many checks and how much. `ids`: sale column value → the key it counts for.
export async function boughtProducts(
  prisma: PrismaService,
  organizationId: string,
  buyer: keyof typeof BUYER_COLUMN,
  ids: Map<string, string>,
  since: Date,
  perBuyer: number,
): Promise<Map<string, { name: string; sales: number; quantity: number }[]>> {
  const out = new Map<string, { name: string; sales: number; quantity: number }[]>();
  if (ids.size === 0) return out;
  const column = BUYER_COLUMN[buyer];
  const rows = await prisma.$queryRaw<{ key: string; name: string; sales: number; quantity: number }[]>`
    WITH latest AS (
      SELECT s.id, k.key, row_number() OVER (PARTITION BY k.key ORDER BY s."soldAt" DESC, s.id DESC) AS n
      FROM unnest(${[...ids.keys()]}::text[], ${[...ids.values()]}::text[]) AS k(buyer, key)
      JOIN sales s ON ${column} = k.buyer
      WHERE s."organizationId" = ${organizationId} AND s."soldAt" >= ${utc(since)} AND s."totalAmount" > s."consignmentAmount"
    )
    SELECT l.key, p.name, count(DISTINCT l.id)::int AS sales, sum(i.quantity)::float8 AS quantity
    FROM latest l JOIN sale_items i ON i."saleId" = l.id JOIN products p ON p.id = i."productId"
    WHERE l.n <= ${perBuyer} AND i."consignmentSupplierId" IS NULL
    GROUP BY l.key, p.name`;
  for (const { key, ...r } of rows) {
    const list = out.get(key);
    if (list) list.push(r);
    else out.set(key, [r]);
  }
  return out;
}

// Member → the channels they currently agree to be written to on (the latest
// decision per channel, as `consentState` reads it).
export async function marketingChannels(prisma: PrismaService, organizationId: string): Promise<Map<string, Set<string>>> {
  const rows = await prisma.$queryRaw<{ memberId: string; channel: string; granted: boolean }[]>`
    SELECT DISTINCT ON ("memberId", channel) "memberId", channel::text AS channel, granted
    FROM loyalty_consents
    WHERE "organizationId" = ${organizationId} AND purpose::text = ${LoyaltyConsentPurpose.MARKETING} AND channel IS NOT NULL
    ORDER BY "memberId", channel, "recordedAt" DESC, id DESC`;
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.granted) continue;
    const set = out.get(r.memberId);
    if (set) set.add(r.channel);
    else out.set(r.memberId, new Set([r.channel]));
  }
  return out;
}
