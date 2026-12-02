import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from "class-validator";
import { GAME_MAX_CARDS_PER_SET, GAME_MAX_PRODUCTS_PER_CARD, GAME_MAX_SETS } from "@bakery-os/shared";

export class GameConfigCardInput {
  @IsString() @MinLength(1) @MaxLength(40)
  name!: string;

  // A file name only (letters, digits, dashes): it is put into a picture address.
  @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,40}$/)
  picture?: string | null;

  @IsArray() @ArrayMaxSize(GAME_MAX_PRODUCTS_PER_CARD) @IsString({ each: true })
  productIds!: string[];
}

export class GameConfigSetInput {
  @IsString() @MinLength(1) @MaxLength(40)
  name!: string;

  @IsOptional() @IsString()
  giftProductId?: string | null;

  @IsArray() @ArrayMaxSize(GAME_MAX_CARDS_PER_SET) @ValidateNested({ each: true }) @Type(() => GameConfigCardInput)
  cards!: GameConfigCardInput[];
}

export class SaveGameConfigDto {
  @IsArray() @ArrayMaxSize(GAME_MAX_SETS) @ValidateNested({ each: true }) @Type(() => GameConfigSetInput)
  sets!: GameConfigSetInput[];
}
