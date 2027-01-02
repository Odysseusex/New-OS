import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import { BakerQuestionStatus as PrismaStatus, Prisma } from "@prisma/client";
import {
  AddBakerQuestionPhotoRequestDto,
  AnswerBakerQuestionRequestDto,
  BAKER_QUESTION_ASK_ROLES,
  BAKER_QUESTION_MAX_MARKS,
  BAKER_QUESTION_MAX_OPTIONS,
  BAKER_QUESTION_MAX_PARTS,
  BAKER_QUESTION_MAX_PHOTOS,
  BAKER_QUESTION_PEOPLE_ROLES,
  BAKER_QUESTION_PHOTO_MAX_CHARS,
  BAKER_QUESTION_TEXT_MAX,
  BakerQuestionAnswerDto,
  BakerQuestionDto,
  BakerQuestionMarkDto,
  BakerQuestionPartDto,
  BakerQuestionPersonDto,
  BakerQuestionStatus,
  CloseBakerQuestionRequestDto,
  CreateBakerQuestionRequestDto,
  ReaskBakerQuestionRequestDto,
  Role,
  bakerQuestionAnswerText,
  bakerQuestionLetter,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { AuditAction, recordAudit } from "../audit/audit";
import { TelegramBotService } from "../telegram/telegram-bot.service";
import { StaffPushService } from "./staff-push.service";

const INCLUDE = {
  photos: { select: { id: true, caption: true, marks: true, width: true, height: true }, orderBy: { position: "asc" as const } },
} satisfies Prisma.BakerQuestionInclude;
type Row = Prisma.BakerQuestionGetPayload<{ include: typeof INCLUDE }>;
type Earlier = BakerQuestionDto["earlier"];

const LIST_MAX = 200;
const MINE_ANSWERED_MAX = 40;

const clip = (value: string | null | undefined, max: number) => value?.trim().slice(0, max) || null;
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const json = (value: unknown) => value as Prisma.InputJsonValue;
const questions = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "вопрос" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "вопроса" : "вопросов"}`;

// «Вопросы» to the people in the workshop. A question is put together as a DRAFT (its photos travel one per
// request), opened together with the others, answered on the phone like a test, read, and closed. Nothing here
// touches stock, money or a document.
@Injectable()
export class BakerQuestionsService {
  private readonly logger = new Logger(BakerQuestionsService.name);

  constructor(
    private prisma: PrismaService,
    private push: StaffPushService,
    @Optional() private telegram?: TelegramBotService,
  ) {}

  private asks(user: AuthenticatedUser): boolean {
    return BAKER_QUESTION_ASK_ROLES.includes(user.role);
  }

  // «Помощник» puts the questions, so it never answers them: an answer is always a person's.
  private mayAnswer(user: AuthenticatedUser, row: Pick<Row, "assigneeIds" | "status">): boolean {
    if (row.status !== PrismaStatus.OPEN && row.status !== PrismaStatus.ANSWERED) return false;
    if (user.role === Role.ASSISTANT) return false;
    return this.asks(user) || row.assigneeIds.length === 0 || row.assigneeIds.includes(user.id);
  }

  async people(user: AuthenticatedUser): Promise<BakerQuestionPersonDto[]> {
    const rows = await this.prisma.user.findMany({
      where: { organizationId: user.organizationId, isActive: true, role: { in: BAKER_QUESTION_PEOPLE_ROLES } },
      select: { id: true, fullName: true, role: true, location: { select: { name: true } } },
      orderBy: { fullName: "asc" },
    });
    return rows.map((r) => ({ id: r.id, name: r.fullName, role: r.role as Role, locationName: r.location?.name ?? null }));
  }

  private async assignees(user: AuthenticatedUser, ids: string[] | undefined): Promise<{ ids: string[]; names: string[] }> {
    const wanted = [...new Set(ids ?? [])];
    if (wanted.length === 0) return { ids: [], names: [] };
    const known = new Map((await this.people(user)).map((p) => [p.id, p.name]));
    if (wanted.some((id) => !known.has(id))) throw new BadRequestException("Кому вопрос: сотрудник не найден среди пекарей и кондитеров");
    return { ids: wanted, names: wanted.map((id) => known.get(id)!) };
  }

  async create(user: AuthenticatedUser, dto: CreateBakerQuestionRequestDto): Promise<BakerQuestionDto> {
    const title = clip(dto.title, BAKER_QUESTION_TEXT_MAX);
    if (!title) throw new BadRequestException("Напишите, о чём вопрос");
    const parts: BakerQuestionPartDto[] = (dto.parts ?? []).map((p) => ({
      text: clip(p.text, BAKER_QUESTION_TEXT_MAX) ?? "",
      options: (p.options ?? []).map((o) => clip(o, 200) ?? "").filter(Boolean),
      hint: clip(p.hint, 120),
    }));
    if (parts.length === 0 || parts.length > BAKER_QUESTION_MAX_PARTS) throw new BadRequestException(`В одном вопросе — от 1 до ${BAKER_QUESTION_MAX_PARTS} пунктов`);
    if (parts.some((p) => !p.text)) throw new BadRequestException("Пустой пункт в вопросе");
    if (parts.some((p) => p.options.length > BAKER_QUESTION_MAX_OPTIONS)) throw new BadRequestException(`Не больше ${BAKER_QUESTION_MAX_OPTIONS} вариантов ответа`);
    const to = await this.assignees(user, dto.assigneeIds);

    const existing = await this.prisma.bakerQuestion.findUnique({
      where: { organizationId_clientId: { organizationId: user.organizationId, clientId: dto.clientId } },
      include: INCLUDE,
    });
    if (existing) return this.toDto(existing, user);
    const row = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({
        where: { id: user.organizationId },
        data: { bakerQuestionSequence: { increment: 1 } },
        select: { bakerQuestionSequence: true },
      });
      return tx.bakerQuestion.create({
        data: {
          organizationId: user.organizationId,
          number: org.bakerQuestionSequence,
          clientId: dto.clientId,
          title,
          comment: clip(dto.comment, BAKER_QUESTION_TEXT_MAX),
          parts: json(parts),
          assigneeIds: to.ids,
          assigneeNames: to.names,
          askedById: user.id,
          askedByName: user.fullName,
        },
        include: INCLUDE,
      });
    });
    return this.toDto(row, user);
  }

  async addPhoto(user: AuthenticatedUser, id: string, dto: AddBakerQuestionPhotoRequestDto): Promise<BakerQuestionDto> {
    await this.load(user, id);
    if (typeof dto.dataUrl !== "string" || dto.dataUrl.length > BAKER_QUESTION_PHOTO_MAX_CHARS) throw new BadRequestException("Фото слишком большое");
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dto.dataUrl);
    if (!match) throw new BadRequestException("Это не фотография");
    const marks: BakerQuestionMarkDto[] = (dto.marks ?? []).slice(0, BAKER_QUESTION_MAX_MARKS).map((m) => ({ label: clip(m.label, 3), x: m.x, y: m.y, w: m.w, h: m.h }));
    if (marks.some((m) => [m.x, m.y, m.w, m.h].some((n) => !(n >= 0 && n <= 1)) || m.x + m.w > 1.001 || m.y + m.h > 1.001)) {
      throw new BadRequestException("Рамка выходит за край фото: доли от 0 до 1");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "baker_questions" WHERE id = ${id} FOR UPDATE`;
      const fresh = await tx.bakerQuestion.findUniqueOrThrow({ where: { id }, select: { status: true, _count: { select: { photos: true } } } });
      if (fresh.status !== PrismaStatus.DRAFT) throw new BadRequestException("Вопрос уже задан — фото добавить нельзя");
      if (fresh._count.photos >= BAKER_QUESTION_MAX_PHOTOS) throw new BadRequestException(`Не больше ${BAKER_QUESTION_MAX_PHOTOS} фото в одном вопросе`);
      await tx.bakerQuestionPhoto.create({
        data: {
          questionId: id,
          position: fresh._count.photos,
          mime: match[1],
          data: match[2],
          bytes: Buffer.from(match[2], "base64").length,
          width: Math.round(dto.width),
          height: Math.round(dto.height),
          caption: clip(dto.caption, 120),
          marks: json(marks),
        },
      });
    });
    return this.findOne(user, id);
  }

  // The questions go out together, so a phone rings once for the lot.
  async open(user: AuthenticatedUser, ids: string[]): Promise<BakerQuestionDto[]> {
    const rows = await this.prisma.bakerQuestion.findMany({ where: { id: { in: ids }, organizationId: user.organizationId }, include: INCLUDE });
    if (rows.length !== new Set(ids).size) throw new NotFoundException("Вопрос не найден");
    const opened: Row[] = [];
    for (const row of rows) {
      const claimed = await this.prisma.$transaction(async (tx) => {
        const res = await tx.bakerQuestion.updateMany({ where: { id: row.id, status: PrismaStatus.DRAFT }, data: { status: PrismaStatus.OPEN, askedAt: new Date() } });
        if (res.count === 1) await this.audit(tx, user, "bakerQuestion.ask", row, { title: row.title, to: row.assigneeNames });
        return res.count === 1;
      });
      if (claimed) opened.push(row);
    }
    if (opened.length > 0) void this.ring(opened);
    const fresh = await this.prisma.bakerQuestion.findMany({ where: { id: { in: ids } }, include: INCLUDE, orderBy: { number: "asc" } });
    return fresh.map((r) => this.toDto(r, user));
  }

  // What the phone shows: the questions put to this person (or to everybody), the open ones first, then the
  // latest answered. Whoever runs the program sees everyone's.
  async mine(user: AuthenticatedUser): Promise<{ open: BakerQuestionDto[]; answered: BakerQuestionDto[] }> {
    const all = [Role.OWNER, Role.ADMIN, Role.OPERATOR, Role.ASSISTANT].includes(user.role);
    const where: Prisma.BakerQuestionWhereInput = {
      organizationId: user.organizationId,
      ...(all ? {} : { OR: [{ assigneeIds: { isEmpty: true } }, { assigneeIds: { has: user.id } }, { answeredById: user.id }] }),
    };
    const [open, answered] = await Promise.all([
      this.prisma.bakerQuestion.findMany({ where: { ...where, status: PrismaStatus.OPEN }, include: INCLUDE, orderBy: { number: "asc" }, take: LIST_MAX }),
      this.prisma.bakerQuestion.findMany({
        where: { ...where, status: { in: [PrismaStatus.ANSWERED, PrismaStatus.CLOSED] } },
        include: INCLUDE,
        orderBy: { answeredAt: "desc" },
        take: MINE_ANSWERED_MAX,
      }),
    ]);
    return { open: open.map((r) => this.toDto(r, user)), answered: answered.map((r) => this.toDto(r, user)) };
  }

  async list(user: AuthenticatedUser, status?: string): Promise<BakerQuestionDto[]> {
    const wanted = Object.values(PrismaStatus).find((s) => s === status?.toUpperCase());
    const rows = await this.prisma.bakerQuestion.findMany({
      where: { organizationId: user.organizationId, ...(wanted ? { status: wanted } : {}) },
      include: INCLUDE,
      orderBy: { number: wanted === PrismaStatus.ANSWERED || wanted === PrismaStatus.OPEN ? "asc" : "desc" },
      take: LIST_MAX,
    });
    return rows.map((r) => this.toDto(r, user));
  }

  async findOne(user: AuthenticatedUser, id: string): Promise<BakerQuestionDto> {
    return this.toDto(await this.load(user, id), user);
  }

  async photo(user: AuthenticatedUser, id: string, photoId: string): Promise<{ mime: string; bytes: Buffer }> {
    await this.load(user, id);
    const photo = await this.prisma.bakerQuestionPhoto.findFirst({ where: { id: photoId, questionId: id } });
    if (!photo) throw new NotFoundException("Фото не найдено");
    return { mime: photo.mime, bytes: Buffer.from(photo.data, "base64") };
  }

  // Every part is answered at once. May be changed until the answer has been read and the question closed.
  async answer(user: AuthenticatedUser, id: string, dto: AnswerBakerQuestionRequestDto): Promise<BakerQuestionDto> {
    const row = await this.load(user, id);
    if (row.status === PrismaStatus.CLOSED || row.status === PrismaStatus.CANCELLED) throw new ConflictException("Этот вопрос уже разобран — ответ не нужен");
    if (!this.mayAnswer(user, row)) throw new ForbiddenException("Этот вопрос задан не вам");
    const parts = this.parts(row);
    if (dto.answers.length !== parts.length) throw new BadRequestException("Ответьте на каждый пункт");
    const answers: BakerQuestionAnswerDto[] = dto.answers.map((a, index) => {
      const words = clip(a.text, BAKER_QUESTION_TEXT_MAX);
      if (a.dontKnow) return { option: null, dontKnow: true, text: null };
      if (a.option !== null && a.option !== undefined) {
        if (!Number.isInteger(a.option) || !parts[index].options[a.option]) throw new BadRequestException("Такого варианта ответа нет");
        return { option: a.option, dontKnow: false, text: null };
      }
      if (words) return { option: null, dontKnow: false, text: words };
      throw new BadRequestException(parts.length === 1 ? "Выберите ответ или напишите свой" : `Нет ответа на пункт ${bakerQuestionLetter(index)}`);
    });
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.bakerQuestion.updateMany({
        where: { id, status: { in: [PrismaStatus.OPEN, PrismaStatus.ANSWERED] } },
        data: { status: PrismaStatus.ANSWERED, answers: json(answers), answeredAt: new Date(), answeredById: user.id, answeredByName: user.fullName },
      });
      if (res.count !== 1) throw new ConflictException("Этот вопрос уже разобран — ответ не нужен");
      await this.audit(tx, user, "bakerQuestion.answer", row, { answers: parts.map((p, i) => bakerQuestionAnswerText(p, answers[i])) });
    });
    if (row.status === PrismaStatus.OPEN) void this.tellAnswered(user);
    return this.findOne(user, id);
  }

  // Something in the answer was unclear: the same question once more, with the remark, to the same people or others.
  async reask(user: AuthenticatedUser, id: string, dto: ReaskBakerQuestionRequestDto): Promise<BakerQuestionDto> {
    const row = await this.load(user, id);
    const followUp = clip(dto.followUp, BAKER_QUESTION_TEXT_MAX);
    if (!followUp) throw new BadRequestException("Напишите, что уточнить");
    if (row.status !== PrismaStatus.ANSWERED) throw new BadRequestException("Переспросить можно только вопрос, на который ответили");
    const to = dto.assigneeIds ? await this.assignees(user, dto.assigneeIds) : { ids: row.assigneeIds, names: row.assigneeNames };
    const parts = this.parts(row);
    const answers = row.answers as unknown as BakerQuestionAnswerDto[];
    const earlier: Earlier = [
      ...(row.earlier as unknown as Earlier),
      { answeredByName: row.answeredByName ?? "—", answeredAt: row.answeredAt!.toISOString(), answerTexts: parts.map((p, i) => bakerQuestionAnswerText(p, answers[i])) },
    ];
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.bakerQuestion.updateMany({
        where: { id, status: PrismaStatus.ANSWERED, answeredAt: row.answeredAt },
        data: {
          status: PrismaStatus.OPEN, followUp, earlier: json(earlier), assigneeIds: to.ids, assigneeNames: to.names,
          answers: Prisma.DbNull, answeredAt: null, answeredById: null, answeredByName: null,
        },
      });
      if (res.count !== 1) throw new ConflictException("Ответ только что изменили — прочитайте его ещё раз");
      await this.audit(tx, user, "bakerQuestion.reask", row, { followUp, to: to.names });
    });
    const fresh = await this.load(user, id);
    void this.ring([fresh]);
    return this.toDto(fresh, user);
  }

  async close(user: AuthenticatedUser, id: string, dto: CloseBakerQuestionRequestDto): Promise<BakerQuestionDto> {
    const row = await this.load(user, id);
    if (row.status === PrismaStatus.CLOSED) return this.toDto(row, user);
    if (row.status !== PrismaStatus.ANSWERED) throw new BadRequestException("Закрыть можно только вопрос, на который ответили. Ненужный — отмените");
    const note = clip(dto.note, 300);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.bakerQuestion.updateMany({
        where: { id, status: PrismaStatus.ANSWERED, ...(dto.answeredAt ? { answeredAt: new Date(dto.answeredAt) } : {}) },
        data: { status: PrismaStatus.CLOSED, closedAt: new Date(), closedById: user.id, closedByName: user.fullName, closeNote: note },
      });
      if (res.count !== 1) throw new ConflictException("Ответ изменили после того, как вы его прочитали — прочитайте ещё раз");
      await this.audit(tx, user, "bakerQuestion.close", row, { note });
    });
    return this.findOne(user, id);
  }

  async cancel(user: AuthenticatedUser, id: string): Promise<BakerQuestionDto> {
    const row = await this.load(user, id);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.bakerQuestion.updateMany({
        where: { id, status: { in: [PrismaStatus.DRAFT, PrismaStatus.OPEN, PrismaStatus.ANSWERED] } },
        data: { status: PrismaStatus.CANCELLED, closedAt: new Date(), closedById: user.id, closedByName: user.fullName },
      });
      if (res.count !== 1) throw new BadRequestException("Вопрос уже разобран");
      await this.audit(tx, user, "bakerQuestion.cancel", row, {});
    });
    return this.findOne(user, id);
  }

  private audit(tx: Prisma.TransactionClient, user: AuthenticatedUser, action: AuditAction, row: Row, after: Record<string, unknown>) {
    return recordAudit(tx, { organizationId: user.organizationId, actorId: user.id, action, entityType: "BakerQuestion", entityId: row.id, after: { number: row.number, ...after } });
  }

  private async load(user: AuthenticatedUser, id: string): Promise<Row> {
    const row = await this.prisma.bakerQuestion.findFirst({ where: { id, organizationId: user.organizationId }, include: INCLUDE });
    if (!row) throw new NotFoundException("Вопрос не найден");
    const concerned = row.assigneeIds.length === 0 || row.assigneeIds.includes(user.id) || row.answeredById === user.id;
    if (!this.asks(user) && (!concerned || row.status === PrismaStatus.DRAFT)) throw new NotFoundException("Вопрос не найден");
    return row;
  }

  private parts(row: Row): BakerQuestionPartDto[] {
    return row.parts as unknown as BakerQuestionPartDto[];
  }

  private toDto(row: Row, user: AuthenticatedUser): BakerQuestionDto {
    const parts = this.parts(row);
    const answers = row.answers as unknown as BakerQuestionAnswerDto[] | null;
    return {
      id: row.id,
      number: row.number,
      status: row.status as BakerQuestionStatus,
      title: row.title,
      comment: row.comment,
      parts,
      photos: row.photos.map((p) => ({
        id: p.id,
        path: `/baker/questions/${row.id}/photos/${p.id}`,
        caption: p.caption,
        ratio: p.height > 0 ? p.width / p.height : 1,
        marks: p.marks as unknown as BakerQuestionMarkDto[],
      })),
      assignees: row.assigneeIds.map((id, i) => ({ id, name: row.assigneeNames[i] ?? "—" })),
      askedByName: row.askedByName,
      askedAt: (row.askedAt ?? row.createdAt).toISOString(),
      answers,
      answerTexts: answers ? parts.map((p, i) => bakerQuestionAnswerText(p, answers[i])) : null,
      answeredByName: row.answeredByName,
      answeredAt: row.answeredAt?.toISOString() ?? null,
      followUp: row.followUp,
      earlier: row.earlier as unknown as Earlier,
      closedAt: row.closedAt?.toISOString() ?? null,
      closedByName: row.closedByName,
      closeNote: row.closeNote,
      answerable: this.mayAnswer(user, row),
    };
  }

  // One notice per person, naming how many questions wait for them now. Never awaited, never throws.
  private async ring(rows: Row[]): Promise<void> {
    try {
      const organizationId = rows[0].organizationId;
      const everybody = rows.some((r) => r.assigneeIds.length === 0)
        ? (await this.prisma.user.findMany({ where: { organizationId, isActive: true, role: { in: BAKER_QUESTION_PEOPLE_ROLES } }, select: { id: true } })).map((u) => u.id)
        : [];
      for (const userId of new Set([...everybody, ...rows.flatMap((r) => r.assigneeIds)])) {
        const waiting = await this.prisma.bakerQuestion.count({
          where: { organizationId, status: PrismaStatus.OPEN, OR: [{ assigneeIds: { isEmpty: true } }, { assigneeIds: { has: userId } }] },
        });
        if (waiting === 0) continue;
        const own = rows.filter((r) => r.assigneeIds.length === 0 || r.assigneeIds.includes(userId));
        await this.push.send(organizationId, [userId], {
          title: `Нужен ваш ответ: ${questions(waiting)}`,
          body: own.map((r) => r.title).join(" · ").slice(0, 160),
          tag: "baker-questions",
          url: "/baker?questions=1",
        });
      }
    } catch (err) {
      this.logger.warn(`Questions push failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  // The owner hears once, when nothing is left unanswered — not after every question.
  private async tellAnswered(by: AuthenticatedUser): Promise<void> {
    try {
      const left = await this.prisma.bakerQuestion.count({ where: { organizationId: by.organizationId, status: PrismaStatus.OPEN } });
      if (left > 0 || !this.telegram?.isEnabled()) return;
      const ready = await this.prisma.bakerQuestion.count({ where: { organizationId: by.organizationId, status: PrismaStatus.ANSWERED } });
      const users = await this.prisma.user.findMany({
        where: { organizationId: by.organizationId, isActive: true, telegramId: { not: null }, role: { in: [Role.OWNER, Role.ADMIN] }, id: { not: by.id } },
        select: { telegramId: true },
      });
      for (const u of users) {
        await this.telegram
          .sendMessage(u.telegramId!, `✅ <b>На все вопросы ответили</b>\nГотово ответов: ${ready}. Последним отвечал(а) ${escapeHtml(by.fullName)}.`)
          .catch((err) => this.logger.warn(`Telegram: ${err instanceof Error ? err.message : err}`));
      }
    } catch (err) {
      this.logger.warn(`Questions notice failed: ${err instanceof Error ? err.message : err}`);
    }
  }
}
