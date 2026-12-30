import { Body, Controller, Get, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { CRM_CONTACT_ROLES, CRM_ROLES, CRM_VIEW_ROLES, LOYALTY_ADMIN_ROLES } from "@bakery-os/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { CrmService } from "./crm.service";
import { ComebackService } from "./comeback.service";
import { MailingService } from "./mailing.service";
import { CrmOrdersService } from "./crm-orders.service";
import { ClubChatService } from "../loyalty/club-chat.service";
import { CreateCrmContactDto, CrmChatBroadcastDto, CrmChatReplyDto, SaveComebackDto, SaveCrmOrderDto, StartMailingDto, TestMailingDto } from "./dto/crm.dto";

// People's names, phones and habits: closed to everyone outside CRM_ROLES.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...CRM_ROLES)
@Controller("crm")
export class CrmController {
  constructor(
    private crm: CrmService,
    private orders: CrmOrdersService,
    private chat: ClubChatService,
    private comeback: ComebackService,
    private mailing: MailingService,
  ) {}

  @Get("today")
  @Roles(...CRM_VIEW_ROLES)
  today(@CurrentUser() user: AuthenticatedUser) {
    return this.crm.today(user.organizationId);
  }

  @Post("contacts")
  @Roles(...CRM_CONTACT_ROLES)
  recordContact(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCrmContactDto) {
    return this.crm.recordContact(user, dto);
  }

  @Get("members")
  @Roles(...CRM_VIEW_ROLES)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("q") q?: string,
    @Query("segment") segment?: string,
    @Query("sort") sort?: string,
    @Query("tier") tier?: string,
  ) {
    return this.crm.list(user.organizationId, { q, segment, sort, tier });
  }

  @Get("members/:id")
  @Roles(...CRM_VIEW_ROLES)
  profile(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.crm.profile(user.organizationId, id);
  }

  @Get("orders")
  @Roles(...CRM_VIEW_ROLES)
  listOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.orders.list(user.organizationId);
  }

  @Post("orders")
  createOrder(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveCrmOrderDto) {
    return this.orders.create(user, dto);
  }

  @Patch("orders/:id")
  updateOrder(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: SaveCrmOrderDto) {
    return this.orders.update(user, id, dto);
  }

  // ── automatic messages to those who stopped coming ────────────────────────

  @Get("comeback")
  @Roles(...CRM_VIEW_ROLES)
  comebackOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.comeback.overview(user.organizationId);
  }

  @Put("comeback")
  @Roles(...LOYALTY_ADMIN_ROLES)
  async comebackSwitch(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveComebackDto) {
    const saved = await this.comeback.setEnabled(user, dto.enabled);
    // In the background: a hundred messages take minutes.
    if (saved.enabled) void this.comeback.runSafely(user.organizationId);
    return saved;
  }

  // ── «Открытка всем»: a picture with a text to everybody we can reach ───────

  @Get("mailing")
  @Roles(...CRM_VIEW_ROLES)
  mailingOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.mailing.overview(user.organizationId);
  }

  @Post("mailing/test")
  @Roles(...LOYALTY_ADMIN_ROLES)
  mailingTest(@CurrentUser() user: AuthenticatedUser, @Body() dto: TestMailingDto) {
    return this.mailing.test(user, dto);
  }

  @Post("mailing")
  @Roles(...LOYALTY_ADMIN_ROLES)
  async mailingStart(@CurrentUser() user: AuthenticatedUser, @Body() dto: StartMailingDto) {
    const started = await this.mailing.start(user, dto);
    // In the background: a thousand messages take minutes.
    void this.mailing.runSafely(started.id);
    return started;
  }

  @Post("mailing/stop")
  @Roles(...LOYALTY_ADMIN_ROLES)
  mailingStop(@CurrentUser() user: AuthenticatedUser) {
    return this.mailing.stop(user);
  }

  // ── chats with customers (the app) ────────────────────────────────────────

  @Get("chats")
  @Roles(...CRM_VIEW_ROLES)
  chats(@CurrentUser() user: AuthenticatedUser) {
    return this.chat.list(user.organizationId);
  }

  @Get("chats/unread")
  @Roles(...CRM_VIEW_ROLES)
  async chatsUnread(@CurrentUser() user: AuthenticatedUser) {
    return { unread: await this.chat.unreadForStaff(user.organizationId) };
  }

  // Whom a mass message can go to, and the ones already sent.
  @Get("chats/overview")
  @Roles(...CRM_VIEW_ROLES)
  chatsOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.chat.overview(user.organizationId);
  }

  @Post("chats/broadcast")
  chatsBroadcast(@CurrentUser() user: AuthenticatedUser, @Body() dto: CrmChatBroadcastDto) {
    return this.chat.broadcast(user, dto.audience, dto.text);
  }

  @Get("chats/:memberId")
  @Roles(...CRM_VIEW_ROLES)
  chatThread(@CurrentUser() user: AuthenticatedUser, @Param("memberId") memberId: string) {
    return this.chat.thread(user.organizationId, memberId);
  }

  @Post("chats/:memberId")
  chatReply(@CurrentUser() user: AuthenticatedUser, @Param("memberId") memberId: string, @Body() dto: CrmChatReplyDto) {
    return this.chat.reply(user, memberId, dto.text);
  }
}
