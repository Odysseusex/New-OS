import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { BAKER_QUESTION_MAX_MARKS, BAKER_QUESTION_MAX_OPTIONS, BAKER_QUESTION_MAX_PARTS, BAKER_QUESTION_PHOTO_MAX_CHARS, BAKER_QUESTION_TEXT_MAX } from "@bakery-os/shared";

export class BakerQuestionPartInput {
  @IsString()
  @MaxLength(BAKER_QUESTION_TEXT_MAX)
  text!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BAKER_QUESTION_MAX_OPTIONS)
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  hint?: string;
}

export class CreateBakerQuestionInput {
  @IsString()
  @MinLength(6)
  @MaxLength(80)
  clientId!: string;

  @IsString()
  @MaxLength(BAKER_QUESTION_TEXT_MAX)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(BAKER_QUESTION_TEXT_MAX)
  comment?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BAKER_QUESTION_MAX_PARTS)
  @ValidateNested({ each: true })
  @Type(() => BakerQuestionPartInput)
  parts!: BakerQuestionPartInput[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  assigneeIds?: string[];
}

export class OpenBakerQuestionsInput {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  ids!: string[];
}

export class BakerQuestionMarkInput {
  @IsOptional()
  @IsString()
  @MaxLength(3)
  label?: string;

  @IsNumber()
  x!: number;

  @IsNumber()
  y!: number;

  @IsNumber()
  w!: number;

  @IsNumber()
  h!: number;
}

export class AddBakerQuestionPhotoInput {
  @IsString()
  @MaxLength(BAKER_QUESTION_PHOTO_MAX_CHARS)
  dataUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  caption?: string;

  @IsInt()
  @Min(1)
  @Max(20000)
  width!: number;

  @IsInt()
  @Min(1)
  @Max(20000)
  height!: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(BAKER_QUESTION_MAX_MARKS)
  @ValidateNested({ each: true })
  @Type(() => BakerQuestionMarkInput)
  marks?: BakerQuestionMarkInput[];
}

export class BakerQuestionAnswerInput {
  @IsOptional()
  @IsInt()
  option?: number | null;

  @IsOptional()
  @IsBoolean()
  dontKnow?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(BAKER_QUESTION_TEXT_MAX)
  text?: string | null;
}

export class AnswerBakerQuestionInput {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BAKER_QUESTION_MAX_PARTS)
  @ValidateNested({ each: true })
  @Type(() => BakerQuestionAnswerInput)
  answers!: BakerQuestionAnswerInput[];
}

export class ReaskBakerQuestionInput {
  @IsString()
  @MaxLength(BAKER_QUESTION_TEXT_MAX)
  followUp!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  assigneeIds?: string[];
}

export class CloseBakerQuestionInput {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @IsOptional()
  @IsISO8601()
  answeredAt?: string;
}
