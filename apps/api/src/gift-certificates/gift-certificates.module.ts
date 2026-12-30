import { Module } from "@nestjs/common";
import { FinanceModule } from "../finance/finance.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { GiftCertificatesController } from "./gift-certificates.controller";
import { GiftCertificatesService } from "./gift-certificates.service";

@Module({
  imports: [FinanceModule, FiscalModule],
  providers: [GiftCertificatesService],
  controllers: [GiftCertificatesController],
})
export class GiftCertificatesModule {}
