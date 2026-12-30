import { BadRequestException, Injectable } from "@nestjs/common";
import { BakerNoteKind as PrismaKind, BakerNoteStatus as PrismaNoteStatus, SupplierIntakeStatus as PrismaIntakeStatus } from "@prisma/client";
import {
  BAKER_HISTORY_MAX_DAYS,
  BAKER_NOTE_STATUS_LABELS_RU,
  BAKER_WRITE_OFF_REASON_LABELS_RU,
  BAKER_WRITE_OFF_ROLES,
  BakerHistoryDto,
  BakerHistoryEntryDto,
  BakerHistoryKind,
  BakerNoteStatus,
  NEIGHBOR_SALE_PAYMENT_LABELS_RU,
  NEIGHBOR_SALE_ROLES,
  SupplierIntakePayment,
  Unit,
  WriteOffReason,
  debtDateKey,
  supplierIntakePaymentLabel,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { round2 } from "../common/money";
import { addDays, startOfZonedDate } from "../common/day-ranges";
import { BakerNotesService } from "./baker-notes.service";
import { NeighborSalesService } from "./neighbor-sales.service";
import { BakerWriteOffsService } from "./baker-write-offs.service";
import { STORAGE_TAKE_NOTE } from "./baker-storage.service";

const DAY_KEY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// «История» on the bakers' phone (owner, 29.12.2026): everything recorded at the workshop in a stretch of days,
// in one list, whoever recorded it. Reads only, and only what the screens of /baker themselves write.
@Injectable()
export class BakerHistoryService {
  constructor(
    private prisma: PrismaService,
    private notes: BakerNotesService,
    private neighbors: NeighborSalesService,
    private writeOffs: BakerWriteOffsService,
  ) {}

  async list(user: AuthenticatedUser, from?: string, to?: string, requestedSource?: string): Promise<BakerHistoryDto> {
    const { source } = await this.notes.resolveSource(user, requestedSource);
    const today = debtDateKey(new Date());
    const toKey = to || today;
    const fromKey = from || toKey;
    if (!DAY_KEY.test(fromKey) || !DAY_KEY.test(toKey)) throw new BadRequestException("Дата — в формате ГГГГ-ММ-ДД");
    if (fromKey > toKey) throw new BadRequestException("Начальная дата позже конечной");
    if (addDays(fromKey, BAKER_HISTORY_MAX_DAYS) <= toKey) throw new BadRequestException(`Не больше ${BAKER_HISTORY_MAX_DAYS} дней за раз`);
    const organizationId = user.organizationId;

    // An operator may open this screen too, but does not see the neighbours' takings.
    const [notes, sales, writeOffs, intakes, takes] = await Promise.all([
      this.noteEntries(user, source.id, fromKey, toKey),
      NEIGHBOR_SALE_ROLES.includes(user.role) ? this.neighbors.between(organizationId, source.id, fromKey, toKey) : [],
      BAKER_WRITE_OFF_ROLES.includes(user.role) ? this.writeOffs.between(organizationId, source.id, fromKey, toKey) : [],
      this.intakeEntries(user, fromKey, toKey),
      this.takeEntries(user, source.id, fromKey, toKey),
    ]);

    const entries: BakerHistoryEntryDto[] = [
      ...notes,
      ...intakes,
      ...takes,
      ...sales.map(({ sale, createdById, returned }) => ({
        key: `sale:${sale.id}`,
        kind: sale.defect ? BakerHistoryKind.DEFECT : BakerHistoryKind.NEIGHBOR,
        documentId: null,
        day: debtDateKey(new Date(sale.at)),
        at: sale.at,
        title: NEIGHBOR_SALE_PAYMENT_LABELS_RU[sale.payment],
        byName: sale.createdByName,
        mine: createdById === user.id,
        total: round2(sale.total - returned),
        payment: sale.payment,
        comment: null,
        status: returned > 0 ? { text: "Был возврат", tone: "bad" as const } : null,
        lines: sale.lines.map((l) => ({ productName: l.productName, unit: l.unit, quantity: l.quantity, unitPrice: l.unitPrice })),
      })),
      ...writeOffs.map(({ writeOff, createdById }) => {
        const salary = writeOff.reason === WriteOffReason.SALARY;
        return {
          key: `writeOff:${writeOff.key}`,
          kind: salary ? BakerHistoryKind.SALARY : BakerHistoryKind.WRITE_OFF,
          documentId: null,
          day: debtDateKey(new Date(writeOff.at)),
          at: writeOff.at,
          title: salary ? (writeOff.comment ?? "Без имени") : (BAKER_WRITE_OFF_REASON_LABELS_RU[writeOff.reason] ?? "Списание"),
          byName: writeOff.createdByName,
          mine: createdById === user.id,
          total: salary ? writeOff.total : null,
          payment: null,
          comment: salary ? null : writeOff.comment,
          status: null,
          lines: writeOff.lines.map((l) => ({ productName: l.productName, unit: l.unit, quantity: l.quantity, unitPrice: salary ? l.unitPrice : null })),
        };
      }),
    ];
    entries.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
    return { from: fromKey, to: toKey, today, sourceLocationId: source.id, entries };
  }

  private async noteEntries(user: AuthenticatedUser, locationId: string, from: string, to: string): Promise<BakerHistoryEntryDto[]> {
    const rows = await this.prisma.bakerNote.findMany({
      where: {
        organizationId: user.organizationId,
        sourceLocationId: locationId,
        day: { gte: startOfZonedDate(from), lt: startOfZonedDate(addDays(to, 1)) },
        status: { not: PrismaNoteStatus.CANCELLED },
      },
      select: {
        id: true,
        number: true,
        kind: true,
        status: true,
        day: true,
        createdAt: true,
        createdById: true,
        createdByName: true,
        comment: true,
        autoPostFailedAt: true,
        customer: { select: { name: true } },
        location: { select: { name: true } },
        lines: { select: { quantity: true, unitPrice: true, product: { select: { name: true, unit: true } } }, orderBy: { position: "asc" } },
      },
    });
    return rows.map((r) => {
      const fridge = r.kind === PrismaKind.FRIDGE;
      const posted = r.status === PrismaNoteStatus.POSTED;
      const failed = !posted && r.autoPostFailedAt !== null;
      return {
        key: `note:${r.id}`,
        kind: fridge ? BakerHistoryKind.FRIDGE : BakerHistoryKind.NOTE,
        documentId: r.id,
        day: debtDateKey(r.day),
        at: r.createdAt.toISOString(),
        title: fridge ? "На завтра" : `№ ${r.number} → ${r.customer?.name ?? r.location?.name ?? ""}`,
        byName: r.createdByName,
        mine: r.createdById === user.id,
        total: fridge ? null : round2(r.lines.reduce((s, l) => s + round2(l.quantity.toNumber() * l.unitPrice.toNumber()), 0)),
        payment: null,
        comment: r.comment,
        status: fridge ? null : failed ? { text: "Не провелась", tone: "bad" as const } : { text: BAKER_NOTE_STATUS_LABELS_RU[r.status as BakerNoteStatus], tone: posted ? ("good" as const) : ("wait" as const) },
        lines: r.lines.map((l) => ({ productName: l.product.name, unit: l.product.unit as Unit, quantity: l.quantity.toNumber(), unitPrice: fridge ? null : l.unitPrice.toNumber() })),
      };
    });
  }

  // Suppliers' papers are photographed for the shops too, so they are not tied to the workshop.
  private async intakeEntries(user: AuthenticatedUser, from: string, to: string): Promise<BakerHistoryEntryDto[]> {
    const rows = await this.prisma.supplierIntake.findMany({
      where: {
        organizationId: user.organizationId,
        createdAt: { gte: startOfZonedDate(from), lt: startOfZonedDate(addDays(to, 1)) },
        status: { not: PrismaIntakeStatus.UPLOADING },
      },
      select: {
        id: true,
        number: true,
        status: true,
        payment: true,
        paymentAccountName: true,
        supplierName: true,
        total: true,
        comment: true,
        rejectReason: true,
        createdAt: true,
        createdById: true,
        createdByName: true,
        location: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      key: `intake:${r.id}`,
      kind: BakerHistoryKind.INTAKE,
      documentId: r.id,
      day: debtDateKey(r.createdAt),
      at: r.createdAt.toISOString(),
      title: `№ ${r.number}${r.supplierName ? ` · ${r.supplierName}` : ""} → ${r.location.name}`,
      byName: r.createdByName,
      mine: r.createdById === user.id,
      total: r.total?.toNumber() ?? null,
      payment: supplierIntakePaymentLabel(r.payment as SupplierIntakePayment, r.paymentAccountName),
      comment: r.status === PrismaIntakeStatus.REJECTED ? (r.rejectReason ?? r.comment) : r.comment,
      status:
        r.status === PrismaIntakeStatus.POSTED
          ? { text: "Занесён в базу", tone: "good" as const }
          : r.status === PrismaIntakeStatus.REJECTED
            ? { text: "Отклонён", tone: "bad" as const }
            : { text: "Ждёт проведения", tone: "wait" as const },
      lines: [],
    }));
  }

  // «Достать в цех»: made as the organization's owner, so the baker is read from the transfer's note.
  private async takeEntries(user: AuthenticatedUser, locationId: string, from: string, to: string): Promise<BakerHistoryEntryDto[]> {
    const rows = await this.prisma.materialRequisition.findMany({
      where: {
        organizationId: user.organizationId,
        kind: "TRANSFER",
        status: "POSTED",
        toLocationId: locationId,
        note: { startsWith: STORAGE_TAKE_NOTE },
        createdAt: { gte: startOfZonedDate(from), lt: startOfZonedDate(addDays(to, 1)) },
      },
      select: {
        id: true,
        note: true,
        createdAt: true,
        createdByName: true,
        fromLocation: { select: { name: true } },
        lines: { select: { quantity: true, product: { select: { name: true, unit: true } } } },
      },
    });
    return rows.map((r) => {
      const byName = r.note?.split(" · ").pop() ?? r.createdByName;
      return {
        key: `take:${r.id}`,
        kind: BakerHistoryKind.STORAGE,
        documentId: null,
        day: debtDateKey(r.createdAt),
        at: r.createdAt.toISOString(),
        title: `Из «${r.fromLocation.name}»`,
        byName,
        mine: byName === user.fullName,
        total: null,
        payment: null,
        comment: null,
        status: null,
        lines: r.lines.map((l) => ({ productName: l.product.name, unit: l.product.unit as Unit, quantity: l.quantity.toNumber(), unitPrice: null })),
      };
    });
  }
}
