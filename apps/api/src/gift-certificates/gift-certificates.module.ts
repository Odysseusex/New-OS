import { Module } from "@nestjs/common";
import { FinanceModule } from "../finance/finance.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { TelegramModule } from "../telegram/telegram.module";
import { CertificateNotifier } from "./certificate-notifier.service";
import { GiftCertificatesController } from "./gift-certificates.controller";
import { GiftCertificatesService } from "./gift-certificates.service";

@Module({
  imports: [FinanceModule, FiscalModule, TelegramModule],
  providers: [GiftCertificatesService, CertificateNotifier],
  controllers: [GiftCertificatesController],
})
export class GiftCertificatesModule {}
