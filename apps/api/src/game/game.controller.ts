import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { LOYALTY_ADMIN_ROLES, LOYALTY_MANAGE_ROLES } from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { RolesGuard } from "../common/guards/roles.guard";
import { SaveGameConfigDto } from "./game.dto";
import { GameService } from "./game.service";

// The bakery's side of «Игра»: which products are cards. The customer's side is GET /club/game.
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("game")
export class GameController {
  constructor(private game: GameService) {}

  @Get("config")
  @Roles(...LOYALTY_MANAGE_ROLES)
  config(@CurrentUser() user: AuthenticatedUser) {
    return this.game.config(user);
  }

  @Put("config")
  @Roles(...LOYALTY_ADMIN_ROLES)
  save(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveGameConfigDto) {
    return this.game.save(user, dto);
  }
}
