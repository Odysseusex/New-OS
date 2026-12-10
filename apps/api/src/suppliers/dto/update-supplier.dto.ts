import { CounterpartyTermsDto } from "../../debts/counterparty-terms.dto";
import { IsEmail, IsInt, IsOptional, IsString, Max, Min, MinLength, ValidateIf } from "class-validator";

export class UpdateSupplierDto extends CounterpartyTermsDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  // Days from an order to delivery; null clears it.
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(0)
  @Max(365)
  deliveryDays?: number | null;
}
