import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import {
  CUSTOMER_VIEW_ROLES,
  PAYMENT_RECORD_ROLES,
  REVENUE_VIEW_ROLES,
  SALE_CREATE_ROLES,
  SALE_RETURN_WITH_APPROVAL_ROLES,
} from "@bakery-os/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../auth/auth.types";
import { SalesService } from "./sales.service";
import { SaleReturnsService } from "./sale-returns.service";
import { CreateSaleDto } from "./dto/create-sale.dto";
import { GetCustomerTrendQueryDto } from "./dto/get-customer-trend-query.dto";
import { GetDemandQueryDto } from "./dto/get-demand-query.dto";
import { CreateSaleReturnDto } from "./dto/create-sale-return.dto";
import { RecordPaymentDto } from "./dto/record-payment.dto";
import { RecordCustomerPaymentDto } from "./dto/record-customer-payment.dto";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("sales")
export class SalesController {
  constructor(
    private salesService: SalesService,
    private saleReturnsService: SaleReturnsService,
  ) {}

  // Returns live under their sale: there is no such thing as a return that
  // isn't reversing a specific one.
  @Get(":id/returns")
  findReturns(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.saleReturnsService.findBySale(user, id);
  }

  // Narrower than selling on purpose — see SALE_RETURN_ROLES.
  @Post(":id/returns")
  @Roles(...SALE_RETURN_WITH_APPROVAL_ROLES)
  createReturn(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: CreateSaleReturnDto,
  ) {
    return this.saleReturnsService.create(user, id, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query("locationId") locationId?: string,
    @Query("limit") limit?: string,
    @Query("offset") offset?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("productId") productId?: string,
    @Query("cashierId") cashierId?: string,
    @Query("paymentMethod") paymentMethod?: string,
    @Query("minTotal") minTotal?: string,
    @Query("maxTotal") maxTotal?: string,
    @Query("number") number?: string,
  ) {
    const amount = (v?: string) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
    return this.salesService.findAll(
      user,
      locationId,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
      productId || undefined,
      {
        number: number && /^\d+$/.test(number.trim()) ? Number(number.trim()) : undefined,
        cashierId: cashierId || undefined,
        paymentMethod: paymentMethod || undefined, minTotal: amount(minTotal), maxTotal: amount(maxTotal) },
    );
  }

  @Get("open-orders")
  @Roles(...SALE_CREATE_ROLES)
  openOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.salesService.openCrmOrders(user);
  }

  // «Заказы тортов» on the till: open orders, nearest first, and «Выдан» when the customer collects one.
  @Get("till-orders")
  @Roles(...SALE_CREATE_ROLES)
  tillOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.salesService.tillOrders(user);
  }

  @Get("till-card-share")
  @Roles(...SALE_CREATE_ROLES)
  tillCardShare(@CurrentUser() user: AuthenticatedUser, @Query("locationId") locationId?: string) {
    return this.salesService.tillCardShare(user, locationId || undefined);
  }

  @Post("till-orders/:id/handed")
  @Roles(...SALE_CREATE_ROLES)
  handOverOrder(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.salesService.handOverOrder(user, id);
  }

  @Get("cashiers")
  cashiers(@CurrentUser() user: AuthenticatedUser, @Query("locationId") locationId?: string) {
    return this.salesService.cashiers(user, locationId);
  }

  @Get("summary")
  @Roles(...REVENUE_VIEW_ROLES)
  summary(@CurrentUser() user: AuthenticatedUser, @Query("locationId") locationId?: string) {
    return this.salesService.summary(user, locationId);
  }

  @Get("report")
  @Roles(...REVENUE_VIEW_ROLES)
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Query("from") from: string,
    @Query("to") to: string,
    @Query("locationId") locationId?: string,
  ) {
    return this.salesService.report(user, new Date(from), new Date(to), locationId);
  }

  // Which products earn, not just which turn over. Declared before
  // @Get(":id") like every other named route on this controller.
  @Get("profitability")
  @Roles(...REVENUE_VIEW_ROLES)
  profitability(
    @CurrentUser() user: AuthenticatedUser,
    @Query("from") from: string,
    @Query("to") to: string,
    @Query("locationId") locationId?: string,
    @Query("directionId") directionId?: string,
  ) {
    return this.salesService.productProfitability(user, new Date(from), new Date(to), locationId, directionId || undefined);
  }

  // Revenue day by day, by hour and by weekday.
  @Get("dynamics")
  @Roles(...REVENUE_VIEW_ROLES)
  dynamics(
    @CurrentUser() user: AuthenticatedUser,
    @Query("from") from: string,
    @Query("to") to: string,
    @Query("locationId") locationId?: string,
  ) {
    return this.salesService.dynamics(user, new Date(from), new Date(to), locationId);
  }

  @Get("demand")
  @Roles(...REVENUE_VIEW_ROLES)
  demandAnalysis(@CurrentUser() user: AuthenticatedUser, @Query() query: GetDemandQueryDto) {
    return this.salesService.demandAnalysis(user, new Date(query.from), new Date(query.to), {
      locationId: query.locationId,
      customerId: query.customerId,
      categoryId: query.categoryId,
      productId: query.productId,
    });
  }

  // Declared before @Get(":id") — otherwise the id route swallows this path.
  // Gated on customer access: this returns one named customer's order history,
  // the same data CustomersController protects.
  @Get("customer-trend")
  @Roles(...CUSTOMER_VIEW_ROLES)
  customerTrend(@CurrentUser() user: AuthenticatedUser, @Query() query: GetCustomerTrendQueryDto) {
    return this.salesService.customerTrend(
      user,
      query.customerId,
      new Date(query.from),
      new Date(query.to),
      { locationId: query.locationId },
    );
  }

  @Get(":id")
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.salesService.findOne(user, id);
  }

  @Post()
  @Roles(...SALE_CREATE_ROLES)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSaleDto) {
    return this.salesService.create(user, dto);
  }

  // A wholesale customer's payment as a whole: unpaid sales oldest first, the rest is an advance.
  @Post("customer-payments")
  @Roles(...PAYMENT_RECORD_ROLES)
  recordCustomerPayment(@CurrentUser() user: AuthenticatedUser, @Body() dto: RecordCustomerPaymentDto) {
    return this.salesService.recordCustomerPayment(user, dto);
  }

  @Post(":id/record-payment")
  @Roles(...PAYMENT_RECORD_ROLES)
  recordPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.salesService.recordPayment(user, id, dto);
  }

  @Get(":id/payments")
  payments(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.salesService.paymentsForSale(user, id);
  }
}
