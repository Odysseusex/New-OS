import { Module } from "@nestjs/common";
import { ProductionService } from "./production.service";
import { ProductionController } from "./production.controller";
import { MaterialRequisitionsService } from "./requisitions.service";
import { MaterialRequisitionsController } from "./requisitions.controller";
import { StockTransfersController } from "./transfers.controller";
import { RecipelessReleaseService } from "./recipeless-release.service";
import { RecipelessReleaseController } from "./recipeless-release.controller";

@Module({
  providers: [ProductionService, MaterialRequisitionsService, RecipelessReleaseService],
  controllers: [MaterialRequisitionsController, StockTransfersController, ProductionController, RecipelessReleaseController],
  exports: [ProductionService, MaterialRequisitionsService, RecipelessReleaseService],
})
export class ProductionModule {}
