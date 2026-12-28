import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { PROMOTION_COUPON_CODE_MAX_LENGTH } from "../../promotions/promotions.constants";
import { GIFT_CERTIFICATES_PER_SALE, PaymentMethod } from "@bakery-os/shared";

export class CreateSaleItemDto {
  @IsString()
  productId!: string;

  @IsNumber()
  @IsPositive()
  quantity!: number;

  @IsNumber()
  @Min(0)
  unitPrice!: number;

  // Only on a marked-down line: what it would have cost at full price.
  // SalesService checks it is actually higher than unitPrice.
  @IsOptional()
  @IsNumber()
  @Min(0)
  fullUnitPrice?: number;
}

export class CreateSalePaymentDto {
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @IsNumber()
  @IsPositive()
  amount!: number;
}

// The card half was taken on the Kaspi terminal, which already moved the
// money. The till is reporting what the terminal returned, so the server
// stores it as given — it has no way to verify it and no business refusing a
// payment that has already happened.
export class CreateSaleTerminalPaymentDto {
  @IsString()
  @MaxLength(32)
  method!: string;

  @IsString()
  @MaxLength(64)
  transactionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  cardMask?: string;
}

// «Заказ торта» taken at the till and paid in full on this check.
export class TillCustomOrderBodyDto {
  @IsString()
  @MaxLength(120)
  customerName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @IsString()
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @IsPositive()
  weightKg?: number | null;

  @IsString()
  dueAt!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  price!: number;
}

// A discount on the whole check at the till: a percent or a sum.
export class ManualDiscountBodyDto {
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100)
  percent?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;
}

export class CreateSaleDto {
  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateSaleTerminalPaymentDto)
  terminalPayment?: CreateSaleTerminalPaymentDto;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amountPaid?: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Срок оплаты — дата в формате ГГГГ-ММ-ДД" })
  paymentDueDate?: string;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  // Gift certificates scanned at the till; what they do not cover is paid by `paymentMethod` / `payments`.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(GIFT_CERTIFICATES_PER_SALE)
  @IsString({ each: true })
  @MaxLength(32, { each: true })
  certificateCodes?: string[];

  // Two or more tenders adding up to the sale total. Absent for an ordinary
  // single-method sale.
  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => CreateSalePaymentDto)
  payments?: CreateSalePaymentDto[];

  // A promotion coupon typed in at the till. The server looks it up, decides
  // which lines it discounts from the product's own category, and claims it
  // — never trusted as a price from the client.
  @IsOptional()
  @IsString()
  @MaxLength(PROMOTION_COUPON_CODE_MAX_LENGTH)
  couponCode?: string;

  // Loyalty member attached at the till, and points to pay with (a discount;
  // the server checks the balance and the share limit itself).
  @IsOptional()
  @IsString()
  loyaltyMemberId?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  loyaltyPointsToRedeem?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => ManualDiscountBodyDto)
  manualDiscount?: ManualDiscountBodyDto;

  // A senior cashier's approval, for a cashier's discount.
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  approvalToken?: string;

  // The cake order (CRM) this sale pays for.
  @IsOptional()
  @IsString()
  crmOrderId?: string;

  // A new cake order taken at the till, created with this sale.
  @IsOptional()
  @ValidateNested()
  @Type(() => TillCustomOrderBodyDto)
  customOrder?: TillCustomOrderBodyDto;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items!: CreateSaleItemDto[];
}
