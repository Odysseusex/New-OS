import { Role } from "./roles";

// «Вопросы» on the bakers' phones (owner, 02.01.2027): whoever enters the papers — «Помощник» above all — meets
// what only the people in the workshop know (whose handwriting, was it paid). Instead of pictures sent around in
// a messenger the question comes to the phone like a test: the photo, a few answers to tap, «Не знаю» and an own
// answer in words. It moves no stock and no money: the answers are read, the documents are made elsewhere.

export enum BakerQuestionStatus {
  // Being put together (photos still on their way): nobody is asked yet.
  DRAFT = "DRAFT",
  OPEN = "OPEN",
  ANSWERED = "ANSWERED",
  // Read and dealt with: the answer cannot be changed any more.
  CLOSED = "CLOSED",
  CANCELLED = "CANCELLED",
}

export const BAKER_QUESTION_STATUS_LABELS_RU: Record<BakerQuestionStatus, string> = {
  [BakerQuestionStatus.DRAFT]: "Готовится",
  [BakerQuestionStatus.OPEN]: "Ждёт ответа",
  [BakerQuestionStatus.ANSWERED]: "Ответили",
  [BakerQuestionStatus.CLOSED]: "Разобран",
  [BakerQuestionStatus.CANCELLED]: "Отменён",
};

// Who may put a question, read every answer and close it.
export const BAKER_QUESTION_ASK_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.PRODUCTION_MANAGER, Role.OPERATOR, Role.ASSISTANT];
// Who a question may be addressed to (and who answers one put to everybody).
export const BAKER_QUESTION_PEOPLE_ROLES: Role[] = [Role.PRODUCTION_STAFF, Role.PRODUCTION_MANAGER];

export const BAKER_QUESTION_MAX_PARTS = 6;
export const BAKER_QUESTION_MAX_OPTIONS = 8;
export const BAKER_QUESTION_MAX_PHOTOS = 6;
export const BAKER_QUESTION_MAX_MARKS = 12;
export const BAKER_QUESTION_PHOTO_MAX_CHARS = 900_000;
export const BAKER_QUESTION_TEXT_MAX = 500;

// The parts of one question are lettered, and a frame on the photo carries the letter it belongs to.
export const bakerQuestionLetter = (index: number): string => "АБВГДЕ"[index] ?? String(index + 1);

export interface BakerQuestionPartDto {
  text: string;
  // Answers to tap; empty = only an own answer in words («У кого купили?»).
  options: string[];
  // Grey words in the field of the own answer.
  hint: string | null;
}

// A red frame on the photo, in shares (0…1) of its width and height.
export interface BakerQuestionMarkDto {
  label: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BakerQuestionPhotoDto {
  id: string;
  // Served with a login only.
  path: string;
  caption: string | null;
  // Width ÷ height, so the screen keeps its place while the picture loads.
  ratio: number;
  marks: BakerQuestionMarkDto[];
}

// Exactly one of the three: a tapped option, «Не знаю», or words of their own.
export interface BakerQuestionAnswerDto {
  option: number | null;
  dontKnow: boolean;
  text: string | null;
}

export interface BakerQuestionDto {
  id: string;
  number: number;
  status: BakerQuestionStatus;
  title: string;
  comment: string | null;
  parts: BakerQuestionPartDto[];
  photos: BakerQuestionPhotoDto[];
  // Empty = everybody in the workshop.
  assignees: { id: string; name: string }[];
  askedByName: string;
  askedAt: string;
  // In the order of `parts`; null until answered.
  answers: BakerQuestionAnswerDto[] | null;
  // The same answers in words, for reading («Да, с Kaspi» / «Не знаю» / what was typed).
  answerTexts: string[] | null;
  answeredByName: string | null;
  answeredAt: string | null;
  // Asked once more: what was unclear, and what had been answered before.
  followUp: string | null;
  earlier: { answeredByName: string; answeredAt: string; answerTexts: string[] }[];
  closedAt: string | null;
  closedByName: string | null;
  closeNote: string | null;
  // May the person looking answer it (or change the answer)?
  answerable: boolean;
}

export interface CreateBakerQuestionRequestDto {
  // The caller's own key: the same request sent twice makes one question.
  clientId: string;
  title: string;
  comment?: string;
  parts: { text: string; options?: string[]; hint?: string }[];
  assigneeIds?: string[];
}

export interface AddBakerQuestionPhotoRequestDto {
  dataUrl: string;
  caption?: string;
  width: number;
  height: number;
  marks?: { label?: string; x: number; y: number; w: number; h: number }[];
}

export interface AnswerBakerQuestionRequestDto {
  answers: { option?: number | null; dontKnow?: boolean; text?: string | null }[];
}

export interface CloseBakerQuestionRequestDto {
  // Shown to whoever answered («Занесли: заказ поставщику № 214»).
  note?: string;
  // `answeredAt` of the answer that was read: an answer changed since is refused, not lost.
  answeredAt?: string;
}

export interface ReaskBakerQuestionRequestDto {
  followUp: string;
  assigneeIds?: string[];
}

export interface BakerQuestionPersonDto {
  id: string;
  name: string;
  role: Role;
  locationName: string | null;
}

export const bakerQuestionAnswerText = (part: BakerQuestionPartDto, answer: BakerQuestionAnswerDto): string =>
  answer.dontKnow ? "Не знаю" : answer.option !== null ? (part.options[answer.option] ?? "—") : (answer.text ?? "—");
