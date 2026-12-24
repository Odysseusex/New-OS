import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Min, MinLength } from "class-validator";
import { ProductType, Unit } from "@bakery-os/shared";

export class CreateProductDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  sku?: string;

  @IsOptional()
  @IsString()
  barcode?: string;

  @IsOptional()
  @IsString()
  ntin?: string;

  @IsEnum(Unit)
  unit!: Unit;

  @IsEnum(ProductType)
  type!: ProductType;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsNumber()
  @Min(0)
  price!: number;

  @IsOptional()
  @IsBoolean()
  trackInventory?: boolean;

  @IsOptional()
  @IsBoolean()
  isPosQuickItem?: boolean;

  @IsOptional()
  @IsBoolean()
  countWeekly?: boolean;

  @IsOptional()
  @IsBoolean()
  loyaltyExcluded?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  minQuantity?: number;

  // Goods under consignment: whose they are, and what we owe per unit sold.
  // Both or neither — ProductsService refuses a half-filled pair.
  @IsOptional()
  @IsString()
  consignmentSupplierId?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  consignmentPrice?: number | null;

  // The one point of sale consignment goods may be on (null = any point).
  @IsOptional()
  @IsString()
  consignmentLocationId?: string | null;
}
