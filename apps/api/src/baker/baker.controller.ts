import { BadRequestException, Body, Controller, Get, Param, Post, Put, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { BAKER_DAY_ROLES, BAKER_NOTE_ROLES, BAKER_PRINT_ROLES, BAKER_AUTO_POST_ROLES, NEIGHBOR_SALE_ROLES, BAKER_WRITE_OFF_ROLES, BAKER_LOW_STOCK_ROLES, SALARY_REPORT_ROLES, Role } from "@bakery-os/shared";

// Reading a day / one note: the bakers and the door laptop («Выдача накладных»).
const NOTE_READ_ROLES = [...new Set([...BAKER_NOTE_ROLES, ...BAKER_PRINT_ROLES])];
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { BakerNotesService } from "./baker-notes.service";
import { BakerDayService } from "./baker-day.service";
import { AddIntakePhotoInput, BakerDayPostInput, CreatePrintJobInput, MarkNotesPrintedInput, CreateSupplierIntakeInput, ResolveSupplierIntakeInput, SaveBakerNoteInput, BakerAutoPostSettingsInput, CreateNeighborSaleInput, BakerStorageTakeInput, CreateBakerWriteOffInput, StaffPushSubscribeInput, StaffPushUnsubscribeInput } from "./baker.dto";
import { SupplierIntakesService } from "./supplier-intakes.service";
import { PrintJobsService } from "./print-jobs.service";
import { isPushEndpoint, StaffPushService } from "./staff-push.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { NeighborSalesService } from "./neighbor-sales.service";
import { BakerStorageService } from "./baker-storage.service";
import { BakerWriteOffsService } from "./baker-write-offs.service";
import { BakerLowStockService } from "./baker-low-stock.service";
import { BakerHistoryService } from "./baker-history.service";
import { PriceListService } from "./price-list.service";

// «Накладные пекарей»: the phone screen (/baker) and the operator's «Накладные за день».
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...BAKER_NOTE_ROLES)
@Controller("baker")
export class BakerController {
  constructor(
    private notes: BakerNotesService,
    private days: BakerDayService,
    private intakes: SupplierIntakesService,
    private printJobs: PrintJobsService,
    private staffPush: StaffPushService,
    private auto: BakerAutoPostService,
    private neighbors: NeighborSalesService,
    private writeOffs: BakerWriteOffsService,
    private lowStock: BakerLowStockService,
    private priceList: PriceListService,
    private storage: BakerStorageService,
    private histories: BakerHistoryService,
  ) {}

  // ── «История»: what was recorded at the workshop on earlier days, whoever recorded it ──
  @Get("history")
  history(@CurrentUser() user: AuthenticatedUser, @Query("from") from?: string, @Query("to") to?: string, @Query("sourceLocationId") sourceLocationId?: string) {
    return this.histories.list(user, from, to, sourceLocationId);
  }

  // ── «Продажа соседу»: a retail sale at the workshop, paid on the spot ──
  @Get("neighbor-sales")
  @Roles(...NEIGHBOR_SALE_ROLES)
  neighborSales(@CurrentUser() user: AuthenticatedUser, @Query("day") day?: string, @Query("sourceLocationId") sourceLocationId?: string, @Query("defect") defect?: string) {
    return this.neighbors.day(user, day, sourceLocationId, defect === "true");
  }

  @Post("neighbor-sales")
  @Roles(...NEIGHBOR_SALE_ROLES)
  sellToNeighbor(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateNeighborSaleInput) {
    return this.neighbors.create(user, dto);
  }

  // ── «Низкие остатки» of the workshop ──
  @Get("stock")
  @Roles(...BAKER_LOW_STOCK_ROLES)
  stockOnHand(@CurrentUser() user: AuthenticatedUser, @Query("sourceLocationId") sourceLocationId?: string, @Query("locationId") locationId?: string) {
    return this.lowStock.onHand(user, { sourceLocationId, locationId });
  }

  // «Достать из морозильника»: storage point → workshop, an ordinary transfer.
  @Post("storage-take")
  @Roles(...BAKER_LOW_STOCK_ROLES)
  takeFromStorage(@CurrentUser() user: AuthenticatedUser, @Body() dto: BakerStorageTakeInput) {
    return this.storage.take(user, dto);
  }

  @Get("low-stock")
  @Roles(...BAKER_LOW_STOCK_ROLES)
  lowStockList(@CurrentUser() user: AuthenticatedUser, @Query("sourceLocationId") sourceLocationId?: string) {
    return this.lowStock.list(user, sourceLocationId);
  }

  // ── «Списание» from the bakers' phone ──
  @Get("write-offs")
  @Roles(...BAKER_WRITE_OFF_ROLES)
  writeOffList(@CurrentUser() user: AuthenticatedUser, @Query("day") day?: string, @Query("sourceLocationId") sourceLocationId?: string) {
    return this.writeOffs.day(user, day, sourceLocationId);
  }

  @Get("write-offs/products")
  @Roles(...BAKER_WRITE_OFF_ROLES)
  writeOffProducts(@CurrentUser() user: AuthenticatedUser, @Query("sourceLocationId") sourceLocationId?: string) {
    return this.writeOffs.products(user, sourceLocationId);
  }

  @Get("salary/info")
  @Roles(...BAKER_WRITE_OFF_ROLES)
  salaryInfo(@CurrentUser() user: AuthenticatedUser) {
    return this.writeOffs.salaryInfo(user);
  }

  @Get("salary/report")
  @Roles(...SALARY_REPORT_ROLES)
  salaryReport(@CurrentUser() user: AuthenticatedUser, @Query("from") from?: string, @Query("to") to?: string) {
    return this.writeOffs.salaryReport(user, from, to);
  }

  @Post("write-offs")
  @Roles(...BAKER_WRITE_OFF_ROLES)
  writeOff(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBakerWriteOffInput) {
    return this.writeOffs.create(user, dto);
  }

  // ── «Проводить накладные сразу» ──
  @Get("settings")
  @Roles(...BAKER_DAY_ROLES)
  settings(@CurrentUser() user: AuthenticatedUser) {
    return this.auto.settings(user);
  }

  @Put("settings")
  @Roles(...BAKER_AUTO_POST_ROLES)
  saveSettings(@CurrentUser() user: AuthenticatedUser, @Body() dto: BakerAutoPostSettingsInput) {
    return this.auto.saveSettings(user, dto);
  }

  @Get("push/key")
  pushKey() {
    return this.staffPush.publicKey();
  }

  @Post("push/subscribe")
  pushSubscribe(@CurrentUser() user: AuthenticatedUser, @Body() dto: StaffPushSubscribeInput) {
    if (!isPushEndpoint(dto.endpoint)) throw new BadRequestException("Неизвестный адрес уведомлений");
    return this.staffPush.subscribe(user.organizationId, user.id, dto);
  }

  @Post("push/unsubscribe")
  pushUnsubscribe(@CurrentUser() user: AuthenticatedUser, @Body() dto: StaffPushUnsubscribeInput) {
    return this.staffPush.unsubscribe(user.id, dto.endpoint);
  }

  // ── «Прайс-лист» on the door laptop: a point's prices for a printed sheet ──
  @Get("price-list")
  @Roles(...BAKER_PRINT_ROLES)
  getPriceList(@CurrentUser() user: AuthenticatedUser, @Query("locationId") locationId?: string) {
    return this.priceList.get(user, locationId);
  }

  // ── «Печать на ноутбуке выдачи» ── (named routes before «print-jobs/:id»)
  @Post("print-jobs")
  @Roles(...BAKER_PRINT_ROLES)
  createPrintJob(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePrintJobInput) {
    return this.printJobs.create(user, dto);
  }

  @Get("print-jobs/laptop")
  @Roles(...BAKER_PRINT_ROLES)
  printLaptop(@CurrentUser() user: AuthenticatedUser) {
    return this.printJobs.laptop(user);
  }

  // Only the door laptop's own login prints, so an owner's screen open elsewhere never takes the job.
  @Get("print-jobs/pending")
  @Roles(Role.DISPATCHER)
  pendingPrintJobs(@CurrentUser() user: AuthenticatedUser) {
    this.auto.kick();
    return this.printJobs.pending(user);
  }

  @Post("print-jobs/:id/claim")
  @Roles(Role.DISPATCHER)
  claimPrintJob(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.printJobs.claim(user, id);
  }

  @Get("print-jobs/:id")
  @Roles(...BAKER_PRINT_ROLES)
  printJob(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.printJobs.findOne(user, id);
  }

  // ── «Приход от поставщика» ──
  @Get("intakes")
  @Roles(...BAKER_DAY_ROLES)
  listIntakes(@CurrentUser() user: AuthenticatedUser, @Query("day") day?: string, @Query("pending") pending?: string) {
    return this.intakes.list(user, { day, pending });
  }

  @Get("intakes/mine")
  myIntakes(@CurrentUser() user: AuthenticatedUser, @Query("before") before?: string, @Query("status") status?: string) {
    const filter = status === "waiting" || status === "posted" || status === "rejected" ? status : "all";
    return this.intakes.mine(user, before ? Number(before) : undefined, filter);
  }

  @Post("intakes")
  createIntake(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSupplierIntakeInput) {
    return this.intakes.create(user, dto);
  }

  @Get("intakes/:id")
  intake(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.intakes.findOne(user, id);
  }

  // Wrapped in an object: a bare null would be an empty body, which the web client cannot parse.
  @Get("intakes/:id/document")
  async intakeDocument(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return { document: await this.intakes.document(user, id) };
  }

  @Post("intakes/:id/photos")
  addIntakePhoto(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: AddIntakePhotoInput) {
    return this.intakes.addPhoto(user, id, dto.dataUrl);
  }

  @Post("intakes/:id/send")
  sendIntake(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.intakes.send(user, id);
  }

  // The picture itself, to a signed-in user only (a supplier's paper is not for the open internet).
  @Get("intakes/:id/photos/:photoId")
  async intakePhoto(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("photoId") photoId: string, @Res() res: Response) {
    const photo = await this.intakes.photo(user, id, photoId);
    res.setHeader("Content-Type", photo.mime);
    res.setHeader("Cache-Control", "private, max-age=86400");
    res.send(photo.bytes);
  }

  @Post("intakes/:id/resolve")
  @Roles(...BAKER_DAY_ROLES)
  resolveIntake(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: ResolveSupplierIntakeInput) {
    return this.intakes.resolve(user, id, dto);
  }

  @Get("catalog")
  catalog(@CurrentUser() user: AuthenticatedUser, @Query("sourceLocationId") sourceLocationId?: string) {
    return this.notes.catalog(user, sourceLocationId);
  }

  @Get("day")
  @Roles(...NOTE_READ_ROLES)
  day(@CurrentUser() user: AuthenticatedUser, @Query("day") day?: string, @Query("sourceLocationId") sourceLocationId?: string) {
    this.auto.kick();
    return this.notes.day(user, day, sourceLocationId);
  }

  @Get("day/preview")
  @Roles(...BAKER_DAY_ROLES)
  preview(@CurrentUser() user: AuthenticatedUser, @Query("day") day: string, @Query("sourceLocationId") sourceLocationId?: string) {
    return this.days.preview(user, day, sourceLocationId);
  }

  @Post("day/post")
  @Roles(...BAKER_DAY_ROLES)
  post(@CurrentUser() user: AuthenticatedUser, @Body() dto: BakerDayPostInput) {
    return this.days.post(user, dto);
  }

  @Get("notes/previous")
  previous(
    @CurrentUser() user: AuthenticatedUser,
    @Query("kind") kind?: string,
    @Query("customerId") customerId?: string,
    @Query("locationId") locationId?: string,
    @Query("sourceLocationId") sourceLocationId?: string,
  ) {
    return this.notes.previous(user, { kind, customerId, locationId, sourceLocationId });
  }

  @Post("notes/print-marks")
  @Roles(...BAKER_PRINT_ROLES)
  markPrinted(@CurrentUser() user: AuthenticatedUser, @Body() dto: MarkNotesPrintedInput) {
    return this.notes.markPrinted(user, dto.noteIds);
  }

  @Post("notes")
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveBakerNoteInput) {
    return this.notes.create(user, dto);
  }

  @Get("notes/:id")
  @Roles(...NOTE_READ_ROLES)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.notes.findOne(user, id);
  }

  @Put("notes/:id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: SaveBakerNoteInput) {
    // A sent note is edited; a posted one is corrected by documents for the difference.
    return this.auto.save(user, id, dto);
  }

  @Post("notes/:id/cancel")
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.notes.cancel(user, id);
  }
}
