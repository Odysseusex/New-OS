import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AppController } from "./app.controller";
import { OrgReferenceInterceptor } from "./common/org-reference.interceptor";
import { PrismaModule } from "./prisma/prisma.module";
import { AuthModule } from "./auth/auth.module";
import { OrganizationsModule } from "./organizations/organizations.module";
import { LocationsModule } from "./locations/locations.module";
import { DirectionsModule } from "./directions/directions.module";
import { DistributionModule } from "./distribution/distribution.module";
import { BakerModule } from "./baker/baker.module";
import { GiftCertificatesModule } from "./gift-certificates/gift-certificates.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { ProductsModule } from "./products/products.module";
import { CategoriesModule } from "./categories/categories.module";
import { ClassificationModule } from "./classification/classification.module";
import { ReferenceDataModule } from "./reference-data/reference-data.module";
import { TillShiftsModule } from "./till-shifts/till-shifts.module";
import { InventoryModule } from "./inventory/inventory.module";
import { SalesModule } from "./sales/sales.module";
import { RecipesModule } from "./recipes/recipes.module";
import { ProductionModule } from "./production/production.module";
import { SuppliersModule } from "./suppliers/suppliers.module";
import { ProcurementModule } from "./procurement/procurement.module";
import { FixedAssetsModule } from "./fixed-assets/fixed-assets.module";
import { PlanningModule } from "./planning/planning.module";
import { LedgerModule } from "./ledger/ledger.module";
import { VehiclesModule } from "./vehicles/vehicles.module";
import { LogisticsModule } from "./logistics/logistics.module";
import { FinanceModule } from "./finance/finance.module";
import { HrModule } from "./hr/hr.module";
import { CustomersModule } from "./customers/customers.module";
import { LoyaltyModule } from "./loyalty/loyalty.module";
import { CrmModule } from "./crm/crm.module";
import { ClubModule } from "./club/club.module";
import { GameModule } from "./game/game.module";
import { DebtsModule } from "./debts/debts.module";
import { UsersModule } from "./users/users.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { QualityModule } from "./quality/quality.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { AiModule } from "./ai/ai.module";
import { TelegramModule } from "./telegram/telegram.module";
import { FiscalModule } from "./fiscal/fiscal.module";
import { ConsignmentModule } from "./consignment/consignment.module";
import { PromotionsModule } from "./promotions/promotions.module";
import { AuditModule } from "./audit/audit.module";
import { CostingModule } from "./costing/costing.service";
import { StocktakeModule } from "./stocktake/stocktake.module";
import { ReconciliationModule } from "./reconciliation/reconciliation.module";
import { BankModule } from "./bank/bank.module";
import { BackupModule } from "./backup/backup.module";
import { CleanStartModule } from "./clean-start/clean-start.module";
import { DemoCompanyModule } from "./demo/demo-company.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    OrganizationsModule,
    LocationsModule,
    DirectionsModule,
    DistributionModule,
    BakerModule,
    GiftCertificatesModule,
    DashboardModule,
    ProductsModule,
    CategoriesModule,
    ClassificationModule,
    ReferenceDataModule,
    TillShiftsModule,
    InventoryModule,
    SalesModule,
    RecipesModule,
    ProductionModule,
    SuppliersModule,
    ProcurementModule,
    FixedAssetsModule,
    PlanningModule,
    LedgerModule,
    VehiclesModule,
    LogisticsModule,
    FinanceModule,
    HrModule,
    CustomersModule,
    LoyaltyModule,
    CrmModule,
    ClubModule,
    GameModule,
    DebtsModule,
    UsersModule,
    InvoicesModule,
    QualityModule,
    NotificationsModule,
    AiModule,
    TelegramModule,
    FiscalModule,
    ConsignmentModule,
    PromotionsModule,
    AuditModule,
    CostingModule,
    StocktakeModule,
    ReconciliationModule,
    BankModule,
    BackupModule,
    CleanStartModule,
    DemoCompanyModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: OrgReferenceInterceptor }],
})
export class AppModule {}
