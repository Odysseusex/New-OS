import { Type } from "class-transformer";
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { GIFT_CERTIFICATE_MAX, GIFT_CERTIFICATE_MIN, GiftCertificatePayment } from "@bakery-os/shared";
import { CreateSaleTerminalPaymentDto } from "../sales/dto/create-sale.dto";

export class IssueGiftCertificateDto {
  @IsNumber({ maxDecimalPlaces: 0 }, { message: "Сумма сертификата — целое число тенге" })
  @Min(GIFT_CERTIFICATE_MIN, { message: `Сумма сертификата — от ${GIFT_CERTIFICATE_MIN} ₸` })
  @Max(GIFT_CERTIFICATE_MAX, { message: `Сумма сертификата — до ${GIFT_CERTIFICATE_MAX} ₸` })
  amount!: number;

  @IsEnum(GiftCertificatePayment)
  payment!: GiftCertificatePayment;

  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  recipient?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateSaleTerminalPaymentDto)
  terminalPayment?: CreateSaleTerminalPaymentDto;
}

export class CancelGiftCertificateDto {
  @IsString()
  @MinLength(5, { message: "Напишите причину (не короче 5 символов)" })
  @MaxLength(300)
  reason!: string;

  @IsBoolean()
  refund!: boolean;
}
