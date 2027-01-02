import { Module } from "@nestjs/common";
import { ProductionModule } from "../production/production.module";
import { SalesModule } from "../sales/sales.module";
import { TelegramModule } from "../telegram/telegram.module";
import { BakerController } from "./baker.controller";
import { BakerNotesService } from "./baker-notes.service";
import { BakerDayService } from "./baker-day.service";
import { SupplierIntakesService } from "./supplier-intakes.service";
import { PrintJobsService } from "./print-jobs.service";
import { StaffPushService } from "./staff-push.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { NeighborSalesService } from "./neighbor-sales.service";
import { BakerStorageService } from "./baker-storage.service";
import { BakerWriteOffsService } from "./baker-write-offs.service";
import { BakerLowStockService } from "./baker-low-stock.service";
import { BakerHistoryService } from "./baker-history.service";
import { PriceListService } from "./price-list.service";
import { BakerQuestionsService } from "./baker-questions.service";
import { BakerQuestionsController } from "./baker-questions.controller";
import { InventoryModule } from "../inventory/inventory.module";

@Module({
  imports: [InventoryModule, ProductionModule, SalesModule, TelegramModule],
  controllers: [BakerQuestionsController, BakerController],
  providers: [BakerNotesService, BakerDayService, SupplierIntakesService, PrintJobsService, StaffPushService, BakerAutoPostService, NeighborSalesService, BakerWriteOffsService, BakerLowStockService, PriceListService, BakerStorageService, BakerHistoryService, BakerQuestionsService],
})
export class BakerModule {}
