import { Body, Controller, Get, Ip, Post, UseGuards } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { BakerPinLoginDto, PinLoginDto, TillApprovalBodyDto } from "./dto/till-pin.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "./auth.types";
import { CurrentUserDto } from "@bakery-os/shared";

@Controller("auth")
export class AuthController {
  constructor(
    private authService: AuthService,
    private prisma: PrismaService,
  ) {}

  @Post("login")
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.authService.login(dto.email, dto.password, ip);
  }

  @UseGuards(JwtAuthGuard)
  @Post("pin-login")
  pinLogin(@CurrentUser() user: AuthenticatedUser, @Body() dto: PinLoginDto) {
    return this.authService.pinLogin(user, dto.pin);
  }

  // The till keeps its login alive while it is in use (owner, 10.12.2026: «Unauthorized» after 8 hours).
  @UseGuards(JwtAuthGuard)
  @Post("refresh")
  refresh(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.refresh(user);
  }

  // A baker's phone: a device key for the signed-in baker, then PIN sign-in with that key.
  @UseGuards(JwtAuthGuard)
  @Post("baker-device")
  bakerDevice(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.bakerDevice(user);
  }

  @Post("baker-pin")
  bakerPin(@Body() dto: BakerPinLoginDto) {
    return this.authService.bakerPinLogin(dto.deviceToken, dto.pin);
  }

  @UseGuards(JwtAuthGuard)
  @Post("till-approval")
  tillApproval(@CurrentUser() user: AuthenticatedUser, @Body() dto: TillApprovalBodyDto) {
    return this.authService.tillApproval(user, dto.pin, dto.action, dto.locationId, dto.detail);
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  async me(@CurrentUser() user: AuthenticatedUser): Promise<CurrentUserDto> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
    });

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      title: user.title,
      organizationId: user.organizationId,
      organization: { id: organization.id, name: organization.name, isDemo: !!organization.demoParentId },
      locationId: user.locationId,
      sharedTill: Boolean(user.sharedTill),
    };
  }
}
