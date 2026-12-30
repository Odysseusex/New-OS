import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { GIFT_CERTIFICATE_CANCEL_ROLES, GIFT_CERTIFICATE_GIFT_ROLES, GIFT_CERTIFICATE_VIEW_ROLES, SALE_CREATE_ROLES } from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { CancelGiftCertificateDto, IssueGiftCertificateDto, PrepareGiftCertificatesDto, SellGiftCertificateDto } from "./gift-certificates.dto";
import { GiftCertificatesService } from "./gift-certificates.service";

const READ = [...new Set([...SALE_CREATE_ROLES, ...GIFT_CERTIFICATE_VIEW_ROLES])];

@Controller("gift-certificates")
@UseGuards(JwtAuthGuard, RolesGuard)
export class GiftCertificatesController {
  constructor(private service: GiftCertificatesService) {}

  @Get()
  @Roles(...READ)
  list(@CurrentUser() user: AuthenticatedUser, @Query("today") today?: string) {
    return this.service.list(user, today === "true");
  }

  @Get("lookup")
  @Roles(...SALE_CREATE_ROLES)
  lookup(@CurrentUser() user: AuthenticatedUser, @Query("code") code: string) {
    return this.service.lookup(user, code);
  }

  @Get(":id")
  @Roles(...SALE_CREATE_ROLES)
  get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.service.get(user, id);
  }

  @Post()
  @Roles(...SALE_CREATE_ROLES)
  issue(@CurrentUser() user: AuthenticatedUser, @Body() dto: IssueGiftCertificateDto) {
    return this.service.issue(user, dto);
  }

  @Post("prepare")
  @Roles(...GIFT_CERTIFICATE_GIFT_ROLES)
  prepare(@CurrentUser() user: AuthenticatedUser, @Body() dto: PrepareGiftCertificatesDto) {
    return this.service.prepare(user, dto);
  }

  @Post("sell")
  @Roles(...SALE_CREATE_ROLES)
  sell(@CurrentUser() user: AuthenticatedUser, @Body() dto: SellGiftCertificateDto) {
    return this.service.sell(user, dto);
  }

  @Post(":id/cancel")
  @Roles(...GIFT_CERTIFICATE_CANCEL_ROLES)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: CancelGiftCertificateDto) {
    return this.service.cancel(user, id, dto);
  }
}
