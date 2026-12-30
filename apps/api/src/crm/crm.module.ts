import { Module } from "@nestjs/common";
import { LoyaltyModule } from "../loyalty/loyalty.module";
import { CrmController } from "./crm.controller";
import { CrmOrdersService } from "./crm-orders.service";
import { CrmService } from "./crm.service";
import { ComebackService } from "./comeback.service";
import { MailingService } from "./mailing.service";

@Module({
  imports: [LoyaltyModule],
  providers: [CrmService, CrmOrdersService, ComebackService, MailingService],
  controllers: [CrmController],
})
export class CrmModule {}
