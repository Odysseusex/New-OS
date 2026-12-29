import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import {
  BAKER_WRITE_OFF_REASONS,
  BAKER_WRITE_OFF_ROLES,
  BakerSalaryInfoDto,
  BakerSalaryReportDto,
  BakerSalaryReportPersonDto,
  BakerWriteOffDto,
  BakerWriteOffProductDto,
  BakerWriteOffsDayDto,
  CreateBakerWriteOffRequestDto,
  NEIGHBOR_SALE_MAX_LINES,
  ProductType,
  SALARY_REPORT_ROLES,
  UNIT_LABELS_RU,
  Unit,
  WriteOffReason,
  debtDateKey,
  normalizeSalaryName,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { round2, round3 } from "../common/money";
import { addDays, startOfZonedDate } from "../common/day-ranges";
import { InventoryService } from "../inventory/inventory.service";
import { BakerNotesService, NOTE_PRODUCT } from "./baker-notes.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { expandRecipe, loadRecipeIndex } from "../recipes/recipe-tree";
import { priceListLocationId } from "../common/price-source";

const SEEN_TTL_MS = 30 * 60_000;
// Movements of one write-off are written in one transaction: same author and reason, within seconds.
const SAME_DOCUMENT_MS = 5_000;
export const BAKER_WRITE_OFF_NOTE = "С телефона пекаря";
// «Списание» takes any own stocked product (owner, 03.12.2026: raw materials too); «Под зарплату» only the bakers' goods.
const WRITE_OFF_PRODUCT = { isActive: true, trackInventory: true, consignmentSupplierId: null };
// A semi-finished product with no stock of its own (cream, dough — all of them, 16.12.2026): it is written
// off as the raw materials its техкарта takes (owner, 16.12.2026: «списать полуфабрикаты в приложении»).
const RECIPE_SEMI_PRODUCT = { isActive: true, trackInventory: false, consignmentSupplierId: null, type: ProductType.SEMI_FINISHED };
const TYPE_ORDER: Record<string, number> = { RAW_MATERIAL: 0, SEMI_FINISHED: 1, PACKAGING: 2, FINISHED_GOOD: 3 };
export const SEMI_WRITE_OFF_LABEL = "Полуфабрикат";
// Names offered on the phone: those used for «Под зарплату» in this many days.
const SALARY_NAMES_DAYS = 180;
const SALARY_REPORT_MAX_DAYS = 366;

// «Списание» from the bakers' phone (owner, 30.11.2026). Nothing new in the books: what the workshop's
// books do not hold yet is released first (the same rule as a note or a neighbour's sale — the bread WAS
// baked), then an ordinary Склад → «Списание» document is made AS THE BAKER at the workshop.
@Injectable()
export class BakerWriteOffsService {
  private readonly seen = new Map<string, number>();

  constructor(
    private prisma: PrismaService,
    private notes: BakerNotesService,
    private auto: BakerAutoPostService,
    private inventory: InventoryService,
  ) {}

  private assertRole(user: AuthenticatedUser) {
    if (!BAKER_WRITE_OFF_ROLES.includes(user.role)) throw new ForbiddenException("Списывать могут пекари и руководители");
  }

  async create(user: AuthenticatedUser, dto: CreateBakerWriteOffRequestDto): Promise<BakerWriteOffsDayDto> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, dto.sourceLocationId);
    const key = `${user.organizationId}:${dto.clientId}`;
    const now = Date.now();
    for (const [k, at] of this.seen) if (now - at > SEEN_TTL_MS) this.seen.delete(k);
    const semiKey = `${key}:pf`;
    if (this.seen.has(key)) return this.day(user, undefined, source.id);

    const salary = dto.reason === WriteOffReason.SALARY;
    if (!salary && !BAKER_WRITE_OFF_REASONS.includes(dto.reason)) throw new BadRequestException("Выберите причину списания");
    const comment = dto.comment?.trim() || null;
    if (dto.reason === WriteOffReason.OTHER && !comment) throw new BadRequestException("Напишите, почему списываете");
    // Until employees are in the program, the name is typed (owner, 30.11.2026) — first name and surname,
    // one spelling, so the month's report never splits one person in two (owner, 20.12.2026).
    const salaryName = salary ? normalizeSalaryName(comment) : null;
    if (salary && !salaryName) throw new BadRequestException("Впишите имя и фамилию сотрудника, который взял");
    const lines = (dto.lines ?? []).filter((l) => l.quantity > 0);
    if (lines.length === 0) throw new BadRequestException("Добавьте хотя бы один товар");
    if (lines.length > NEIGHBOR_SALE_MAX_LINES) throw new BadRequestException(`Не больше ${NEIGHBOR_SALE_MAX_LINES} строк`);
    const ids = lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Один и тот же товар указан дважды");
    if (lines.some((l) => !Number.isFinite(l.quantity) || l.quantity > 10_000)) throw new BadRequestException("Проверьте количество");
    const products = await this.prisma.product.findMany({
      where: { organizationId: user.organizationId, id: { in: ids }, ...(salary ? NOTE_PRODUCT : { OR: [WRITE_OFF_PRODUCT, RECIPE_SEMI_PRODUCT] }) },
      select: { id: true, name: true, type: true, trackInventory: true, unit: true },
    });
    if (products.length !== ids.length) throw new BadRequestException("Одного из товаров нет в программе — выберите товар из списка");
    const byId = new Map(products.map((p) => [p.id, p]));
    const all = lines.map((l) => ({ productId: l.productId, productName: byId.get(l.productId)!.name, quantity: round3(l.quantity) }));
    const isRecipeSemi = (id: string) => byId.get(id)!.type === ProductType.SEMI_FINISHED && !byId.get(id)!.trackInventory;
    const items = all.filter((i) => !isRecipeSemi(i.productId));
    const semis = all.filter((i) => isRecipeSemi(i.productId));
    // Checked before anything is written: a semi-finished product the техкарта cannot lay out stops the whole request.
    const semiLines = semis.length > 0 && !this.seen.has(semiKey) ? await this.semiRawLines(user.organizationId, semis) : [];

    // Only baked goods may be «released» first (the bread was baked); a raw material is written off strictly
    // from what the workshop's books hold — the ordinary write-off refuses more than that.
    const baked = items.filter((i) => byId.get(i.productId)!.type === ProductType.FINISHED_GOOD);
    if (baked.length > 0) {
      const actor = await this.auto.actor(user.organizationId);
      await this.auto.releaseShortage(actor, source.id, baked, "списание с телефона пекаря");
    }
    // Two documents when both kinds are in one request, each remembered on its own: a resend after the
    // second one failed never writes the first again.
    if (semiLines.length > 0) {
      const made = semis.map((s) => `${s.productName} ${formatQty(s.quantity)} ${UNIT_LABELS_RU[byId.get(s.productId)!.unit as Unit]}`).join(", ");
      const text = `${SEMI_WRITE_OFF_LABEL}: ${made}${comment ? ` · ${comment}` : ""}`;
      await this.inventory.applyBatch(user, "write-off", {
        locationId: source.id,
        writeOffReason: dto.reason,
        reason: `${BAKER_WRITE_OFF_NOTE}: ${text}`,
        lines: semiLines,
        // The raw materials WERE used to make it: like production consumption, they may go below zero
        // while «Уход в минус» is on (a forgotten supplier intake must not block the write-off).
        allowNegative: true,
      });
      this.seen.set(semiKey, Date.now());
    }
    if (items.length > 0) {
      const text = salaryName ?? comment;
      await this.inventory.applyBatch(user, "write-off", {
        locationId: source.id,
        writeOffReason: dto.reason,
        reason: text ? `${BAKER_WRITE_OFF_NOTE}: ${text}` : BAKER_WRITE_OFF_NOTE,
        lines: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        // The shop's price at this moment, kept on the row: a later price change never alters what was taken.
        salaryPrices: salary ? (await this.salaryPrices(user.organizationId, items.map((i) => i.productId))).prices : undefined,
      });
    }
    this.seen.set(key, Date.now());
    return this.day(user, undefined, source.id);
  }

  // The stocked things the техкарты of these semi-finished products take for these quantities, summed
  // per product (virtual fillings inside are laid out too; untracked items such as water are left out).
  private async semiRawLines(organizationId: string, semis: { productId: string; productName: string; quantity: number }[]) {
    const index = await loadRecipeIndex(this.prisma, organizationId, semis.map((s) => s.productId));
    const total = new Map<string, number>();
    for (const semi of semis) {
      const recipe = index.get(semi.productId);
      if (!recipe || recipe.yieldQuantity <= 0) throw new BadRequestException(`У «${semi.productName}» нет действующей техкарты — списать по ней нечего`);
      const { lines, missing } = expandRecipe(recipe, semi.quantity / recipe.yieldQuantity, index);
      if (missing.length > 0) throw new BadRequestException(`В техкарте «${semi.productName}» нет техкарты у: ${missing.join(", ")}`);
      for (const line of lines) {
        if (!line.ingredient.trackInventory) continue;
        total.set(line.ingredient.productId, (total.get(line.ingredient.productId) ?? 0) + line.quantity);
      }
    }
    const out = [...total.entries()].map(([productId, quantity]) => ({ productId, quantity: round3(quantity) })).filter((l) => l.quantity > 0);
    if (out.length === 0) throw new BadRequestException(`В техкарте «${semis.map((s) => s.productName).join("», «")}» нет сырья, которое учитывается на складе`);
    return out;
  }

  // Goods taken against the salary are counted at the shop's price (owner, 20.12.2026: «по цене на точках»):
  // the first active shop's list (its «Цены: как на точке …» followed), the base price where it has none.
  private async salaryPrices(organizationId: string, productIds?: string[]) {
    const store = await this.prisma.location.findFirst({
      where: { organizationId, type: "STORE", isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    });
    const products = await this.prisma.product.findMany({
      where: { organizationId, ...(productIds ? { id: { in: productIds } } : NOTE_PRODUCT) },
      select: { id: true, price: true },
    });
    const prices = new Map(products.map((p) => [p.id, p.price.toNumber()]));
    if (store) {
      const listId = await priceListLocationId(this.prisma, organizationId, store.id);
      const own = await this.prisma.productLocationPrice.findMany({
        where: { locationId: listId, productId: { in: products.map((p) => p.id) } },
        select: { productId: true, price: true },
      });
      for (const row of own) prices.set(row.productId, row.price.toNumber());
    }
    return { store, prices };
  }

  async salaryInfo(user: AuthenticatedUser): Promise<BakerSalaryInfoDto> {
    this.assertRole(user);
    const [{ store, prices }, rows] = await Promise.all([
      this.salaryPrices(user.organizationId),
      this.prisma.stockMovement.findMany({
        where: {
          organizationId: user.organizationId,
          type: "WRITE_OFF",
          writeOffReason: WriteOffReason.SALARY,
          createdAt: { gte: new Date(Date.now() - SALARY_NAMES_DAYS * 86_400_000) },
        },
        select: { reason: true },
        orderBy: { createdAt: "desc" },
        take: 2000,
      }),
    ]);
    const names: string[] = [];
    const seen = new Set<string>();
    for (const r of rows) {
      const name = normalizeSalaryName(commentOf(r.reason));
      if (!name || seen.has(name.toLocaleLowerCase("ru"))) continue;
      seen.add(name.toLocaleLowerCase("ru"));
      names.push(name);
    }
    return { priceLocationName: store?.name ?? null, prices: Object.fromEntries(prices), names };
  }

  // «Под зарплату» for any period, every point, per person: what was taken, when, at the price stamped then.
  async salaryReport(user: AuthenticatedUser, from?: string, to?: string): Promise<BakerSalaryReportDto> {
    if (!SALARY_REPORT_ROLES.includes(user.role)) throw new ForbiddenException("Нет доступа к отчёту «Под зарплату»");
    const today = debtDateKey(new Date());
    const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
    const fromKey = isDay(from) ? from! : `${today.slice(0, 8)}01`;
    const toKey = isDay(to) ? to! : today;
    if (fromKey > toKey) throw new BadRequestException("Начало периода позже конца");
    if (Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`) > SALARY_REPORT_MAX_DAYS * 86_400_000) {
      throw new BadRequestException(`Период не больше ${SALARY_REPORT_MAX_DAYS} дней`);
    }
    const rows = await this.prisma.stockMovement.findMany({
      where: {
        organizationId: user.organizationId,
        type: "WRITE_OFF",
        writeOffReason: WriteOffReason.SALARY,
        voidLine: null,
        createdAt: { gte: startOfZonedDate(fromKey), lt: startOfZonedDate(addDays(toKey, 1)) },
      },
      select: {
        createdAt: true,
        reason: true,
        quantity: true,
        salaryPrice: true,
        product: { select: { name: true, unit: true, price: true } },
        location: { select: { name: true } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    const people = new Map<string, BakerSalaryReportPersonDto>();
    let total = 0;
    for (const r of rows) {
      const raw = commentOf(r.reason);
      // Rows written before names had to be two words keep the spelling they were typed with.
      const name = normalizeSalaryName(raw) ?? raw?.trim() ?? "Без имени";
      const key = name.toLocaleLowerCase("ru");
      const quantity = r.quantity.toNumber();
      const unitPrice = r.salaryPrice?.toNumber() ?? r.product.price.toNumber();
      const amount = round2(quantity * unitPrice);
      const person = people.get(key) ?? { name, total: 0, entries: [] };
      person.entries.push({
        at: r.createdAt.toISOString(),
        locationName: r.location.name,
        createdByName: r.createdBy.fullName,
        productName: r.product.name,
        unit: r.product.unit as Unit,
        quantity,
        unitPrice,
        amount,
      });
      person.total = round2(person.total + amount);
      people.set(key, person);
      total = round2(total + amount);
    }
    return {
      from: fromKey,
      to: toKey,
      total,
      people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "ru")),
    };
  }

  async products(user: AuthenticatedUser, requestedSource?: string): Promise<BakerWriteOffProductDto[]> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, requestedSource);
    const [products, semis, levels] = await Promise.all([
      this.prisma.product.findMany({
        where: { organizationId: user.organizationId, ...WRITE_OFF_PRODUCT },
        select: { id: true, name: true, sku: true, unit: true, type: true },
      }),
      this.prisma.product.findMany({
        where: { organizationId: user.organizationId, ...RECIPE_SEMI_PRODUCT, recipe: { is: { isActive: true } } },
        select: { id: true, name: true, sku: true, unit: true, type: true },
      }),
      this.prisma.stockLevel.findMany({ where: { organizationId: user.organizationId, locationId: source.id }, select: { productId: true, quantity: true } }),
    ]);
    const onHand = new Map(levels.map((l) => [l.productId, l.quantity.toNumber()]));
    return [
      ...products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, unit: p.unit as Unit, type: p.type as ProductType, onHand: onHand.get(p.id) ?? 0 })),
      ...semis.map((p) => ({ id: p.id, name: p.name, sku: p.sku, unit: p.unit as Unit, type: p.type as ProductType, onHand: 0, fromRecipe: true })),
    ].sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) || a.name.localeCompare(b.name, "ru"));
  }

  // The day's write-offs at the workshop, everyone's (owner, 29.12.2026).
  async day(user: AuthenticatedUser, dayKey?: string, requestedSource?: string): Promise<BakerWriteOffsDayDto> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, requestedSource);
    const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : debtDateKey(new Date());
    return { day: key, writeOffs: (await this.between(user.organizationId, source.id, key, key)).map(({ writeOff }) => writeOff) };
  }

  // Almaty days from … to, both included, newest first. An annulled write-off and goods written off by a
  // customer's return are not the bakers' entries.
  async between(organizationId: string, locationId: string, fromKey: string, toKey: string): Promise<{ writeOff: BakerWriteOffDto; createdById: string }[]> {
    const rows = await this.prisma.stockMovement.findMany({
      where: {
        organizationId,
        locationId,
        type: "WRITE_OFF",
        batchId: null,
        saleReturnId: null,
        voidLine: null,
        createdAt: { gte: startOfZonedDate(fromKey), lt: startOfZonedDate(addDays(toKey, 1)) },
      },
      select: {
        createdAt: true,
        createdById: true,
        reason: true,
        writeOffReason: true,
        quantity: true,
        productId: true,
        salaryPrice: true,
        product: { select: { name: true, unit: true, price: true } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    const docs: (BakerWriteOffDto & { by: string; last: number })[] = [];
    for (const r of rows) {
      const at = r.createdAt.getTime();
      const reason = (r.writeOffReason ?? WriteOffReason.OTHER) as WriteOffReason;
      const comment = commentOf(r.reason);
      const prev = docs[docs.length - 1];
      if (!prev || prev.by !== r.createdById || prev.reason !== reason || prev.comment !== comment || at - prev.last > SAME_DOCUMENT_MS) {
        docs.push({ key: `${r.createdById}:${at}`, at: r.createdAt.toISOString(), reason, comment, createdByName: r.createdBy.fullName, lines: [], total: 0, by: r.createdById, last: at });
      }
      const doc = docs[docs.length - 1];
      doc.last = at;
      const unitPrice = r.salaryPrice?.toNumber() ?? r.product.price.toNumber();
      doc.lines.push({ productId: r.productId, productName: r.product.name, unit: r.product.unit as Unit, quantity: r.quantity.toNumber(), unitPrice });
      doc.total = round2(doc.total + r.quantity.toNumber() * unitPrice);
    }
    return docs.reverse().map(({ by, last: _last, ...writeOff }) => ({ writeOff, createdById: by }));
  }
}

function commentOf(reason: string | null): string | null {
  if (!reason || reason === BAKER_WRITE_OFF_NOTE) return null;
  return reason.startsWith(`${BAKER_WRITE_OFF_NOTE}: `) ? reason.slice(BAKER_WRITE_OFF_NOTE.length + 2) : reason;
}

function formatQty(q: number): string {
  return String(q).replace(".", ",");
}
