import { Body, Controller, Get, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { RECONCILIATION_ROLES, Role, SHELF_COUNT_REPORT_ROLES } from "@bakery-os/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { ShelfCountService } from "./shelf-count.service";

class AddShelfCountEntryInput {
  @IsString()
  @MaxLength(80)
  clientId!: string;

  @IsString()
  @MaxLength(80)
  deviceId!: string;

  @IsString()
  productId!: string;

  @IsIn(["ADD", "SET"])
  kind!: "ADD" | "SET";

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  quantity!: number;
}

class ZeroUncountedInput {
  @IsString()
  @MaxLength(80)
  deviceId!: string;

  @IsArray()
  @ArrayMaxSize(2000)
  @IsString({ each: true })
  productIds!: string[];
}

class ShelfCountSettingsInput {
  @IsInt()
  @Min(1)
  @Max(7)
  weeklyCountWeekday!: number;
}

class ShelfCountDayInput {
  @IsString()
  locationId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
}

// «Пересчёт» on the cashiers' phones. The counting routes are the shared phone login's own; the two
// «Сверка дня» routes (what the phones have done, «Вернуть на пересчёт») are the managers'.
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ShelfCountController {
  constructor(private service: ShelfCountService) {}

  // What every point's phones sent that day: the bakers' screen and Склад → «Пересчёты».
  @Get("count/report")
  @Roles(...SHELF_COUNT_REPORT_ROLES)
  report(@CurrentUser() user: AuthenticatedUser, @Query("date") date?: string) {
    return this.service.report(user, date);
  }

  // «Пересчитывать раз в неделю»: which day, and which products are marked (Склад → «Пересчёты»).
  @Get("count/settings")
  @Roles(...SHELF_COUNT_REPORT_ROLES)
  settings(@CurrentUser() user: AuthenticatedUser) {
    return this.service.settings(user);
  }

  @Put("count/settings")
  @Roles(Role.OWNER, Role.ADMIN)
  updateSettings(@CurrentUser() user: AuthenticatedUser, @Body() dto: ShelfCountSettingsInput) {
    return this.service.updateSettings(user, dto);
  }

  @Get("count")
  @Roles(Role.SHELF_COUNTER)
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.service.get(user);
  }

  @Post("count/entries")
  @Roles(Role.SHELF_COUNTER)
  add(@CurrentUser() user: AuthenticatedUser, @Body() dto: AddShelfCountEntryInput) {
    return this.service.addEntry(user, dto);
  }

  @Post("count/zero-uncounted")
  @Roles(Role.SHELF_COUNTER)
  zeroUncounted(@CurrentUser() user: AuthenticatedUser, @Body() dto: ZeroUncountedInput) {
    return this.service.zeroUncounted(user, dto);
  }

  @Post("count/send")
  @Roles(Role.SHELF_COUNTER)
  send(@CurrentUser() user: AuthenticatedUser) {
    return this.service.send(user);
  }

  @Get("reconciliation/phone-count")
  @Roles(...RECONCILIATION_ROLES)
  status(@CurrentUser() user: AuthenticatedUser, @Query("locationId") locationId: string | undefined, @Query("date") date: string) {
    return this.service.status(user, locationId, date);
  }

  @Post("reconciliation/phone-count/reopen")
  @Roles(...RECONCILIATION_ROLES)
  reopen(@CurrentUser() user: AuthenticatedUser, @Body() dto: ShelfCountDayInput) {
    return this.service.reopen(user, dto.locationId, dto.date);
  }
}
