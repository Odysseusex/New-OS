import { BadRequestException, Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { RECIPELESS_SETTLE_ROLES } from "@bakery-os/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { RecipelessReleaseService } from "./recipeless-release.service";

// «Выпуск без техкарты»: what was released without consuming raw materials, and the one press that
// consumes them once the техкарта exists (owner/admin only — the owner's yes).
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("production/recipeless")
export class RecipelessReleaseController {
  constructor(private service: RecipelessReleaseService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.service.list(user);
  }

  @Get("preview")
  preview(@CurrentUser() user: AuthenticatedUser, @Query("productId") productId?: string, @Query("locationId") locationId?: string) {
    if (!productId || !locationId) throw new BadRequestException("Не указан товар или точка");
    return this.service.preview(user, productId, locationId);
  }

  @Post("settle")
  @Roles(...RECIPELESS_SETTLE_ROLES)
  settle(@CurrentUser() user: AuthenticatedUser, @Body() body: { productId?: string; locationId?: string; signature?: string }) {
    if (!body?.productId || !body.locationId || !body.signature) throw new BadRequestException("Не указан товар, точка или расчёт");
    return this.service.settle(user, body.productId, body.locationId, body.signature);
  }
}
