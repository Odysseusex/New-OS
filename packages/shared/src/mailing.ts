// «Открытка всем»: one picture with a short text to every customer the program can
// reach by itself (the app, else Telegram), and a list for the rest, written to by hand.

export interface MailingPicture {
  // Served by the web app under /site, on every domain of ours.
  path: string;
  label: string;
}

export const MAILING_PICTURES: MailingPicture[] = [{ path: "/site/promo/new-year-2027-b.jpg", label: "Жаңа жылдық торттар" }];

// Added under a WhatsApp message sent by hand: WhatsApp shows the page's picture above it.
export const MAILING_PAGE = "https://www.ar-amir.com/torttar";
// The mark a person leaves in the CRM after sending one by hand.
export const MAILING_CONTACT_NOTE = "Открытка";

// Under Telegram's 1024 characters for a caption, with room for a name and an amount.
export const MAILING_TEXT_MAX = 900;
// From this many bonuses the customer is told their amount; less is not worth naming.
export const MAILING_POINTS_FROM = 1000;
// Nobody is written to at night.
export const MAILING_FROM_HOUR = 9;
export const MAILING_TO_HOUR = 22;

export const MAILING_NAME = "{имя}";
export const MAILING_POINTS = "{баллы}";

export const MAILING_DEFAULT_TEXT = `{имя}, келе жатқан Жаңа жылыңыз құтты болсын! 🎄

Мерекелік дастарқаныңызға жаңа жылдық безендірілген торттар дайындадық. Жартысын да алуға болады.

Күтеміз! Ar Amir`;

export const MAILING_DEFAULT_POINTS_TEXT = `{имя}, келе жатқан Жаңа жылыңыз құтты болсын! 🎄

Мерекелік дастарқаныңызға жаңа жылдық безендірілген торттар дайындадық. Картаңызда {баллы} бонус бар, олармен чектің 30%-ына дейін төлей аласыз.

Күтеміз! Ar Amir`;

// The template with the customer's own name and amount. Without a name the greeting
// starts with its next word, as a capital.
export function mailingText(template: string, ctx: { name: string | null; points: number }): string {
  const amount = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.floor(ctx.points)).replace(/\s/g, "\u00a0");
  let text = template.replace(/\r\n/g, "\n").trim().split(MAILING_POINTS).join(amount);
  if (ctx.name) return text.split(MAILING_NAME).join(ctx.name);
  text = text.replace(/\{имя\}[,!]?\s*/g, "");
  return text ? text[0].toLocaleUpperCase("ru") + text.slice(1) : text;
}

// APP — into the app, the phone rang; TELEGRAM — by the bot; CHAT — waits in the app's
// chat, no phone to ring; NONE — it could not be handed over.
export type MailingState = "WAITING" | "APP" | "TELEGRAM" | "CHAT" | "NONE";
export type MailingStatus = "SENDING" | "STOPPED" | "DONE";

export interface MailingDto {
  id: string;
  picture: string;
  text: string;
  pointsText: string;
  status: MailingStatus;
  byName: string;
  at: string;
  finishedAt: string | null;
  states: Record<MailingState, number>;
  total: number;
}

export interface MailingPersonDto {
  memberId: string;
  name: string | null;
  phone: string;
  points: number;
  // Somebody from the bakery already wrote to them today.
  written: boolean;
}

export interface MailingOverviewDto {
  // Whom the program can write to by itself, and how many of them would be told their amount.
  reachable: number;
  withPoints: number;
  // Agreed to WhatsApp messages and reachable by nothing else.
  byHand: MailingPersonDto[];
  // Neither the program nor a person may write to them: no consent to messages.
  noConsent: number;
  latest: MailingDto | null;
}

export interface StartMailingRequestDto {
  picture: string;
  text: string;
  pointsText: string;
}
