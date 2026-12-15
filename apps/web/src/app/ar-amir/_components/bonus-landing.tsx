"use client";

import { useEffect, useState } from "react";
import { CakeSlice, Croissant, Wheat } from "lucide-react";
import type { ClubInfoDto } from "@bakery-os/shared";
import { clubApi } from "@/lib/club-api";
import { promoSans, promoSerif } from "@/lib/promo-fonts";
import { OUR_FRONT_PHOTO, neighborOf } from "@/lib/neighbors";
import { BONUS } from "../site-info";
import "./bonus-landing.css";

// The page the opening poster's QR opens (ar-amir.com/bonus/<neighbour>): the
// bonus, where we are, how to get it. Kazakh first — the poster is Kazakh — with
// Russian one tap away. The terms are the programme's own settings, read live.
type Lang = "kz" | "ru";
const fmt = new Intl.NumberFormat("ru-RU");
const ruDays = (n: number) => {
  const d = n % 10;
  const t = n % 100;
  return `${n} ${d === 1 && t !== 11 ? "день" : d >= 2 && d <= 4 && (t < 12 || t > 14) ? "дня" : "дней"}`;
};

const T = {
  kz: {
    kicker: "Ашылуымызға орай",
    bonus: "бонус",
    sub: "бонустық картаңызға — алғашқы сатып алудан кейін",
    days: "Тек 3 күн!",
    cta: "Бонусты алу",
    where: (m: number) => `Біз сізден бар болғаны ${m} метр жердеміз!`,
    sign: "Бізді осы маңдайшадан танисыз",
    us: "Біз осындамыз",
    you: "Сіз осындасыз",
    meters: "метр",
    how: "Бонусты қалай алуға болады",
    steps: (points: string, channel: string | null) => [
      ["Қосымшаны ашыңыз", "Батырманы басыңыз да, қосымшаны телефон экранына қосыңыз"],
      ["Телефон нөміріңізбен кіріңіз", channel ? `Нөміріңізді ${channel} арқылы растайсыз — бір минут` : "Бір минут қана уақыт алады"],
      ["Кассада картаңызды көрсетіңіз", `Алғашқы сатып алудан кейін картаңызға ${points} бонус түседі`],
    ],
    termsTitle: "Шарттары",
    opens: (d: number) =>
      d <= 0
        ? "Бонус алғашқы сатып алудан кейін бірден ашылады"
        : d === 1
          ? "Бонус алғашқы сатып алудан кейін келесі күні ашылады"
          : `Бонус алғашқы сатып алудан ${d} күн өткен соң ашылады`,
    redeem: (p: number) => `Бонуспен чектің ${p} %-ына дейін төлей аласыз`,
    lives: (d: number) => `Бонустың жарамдылық мерзімі — ${d} күн`,
    offerTitle: "Бізде",
    offer: ["Табиғи ашытқымен дайындалған нан", "Дәмді торттар мен десерттер", "Күнделікті жаңа піскен тоқаштар"],
    come: "Алысқа бармаңыз, бізге соғып кетіңіз!",
    wait: "AR AMIR сізді күтеді!",
  },
  ru: {
    kicker: "В честь открытия",
    bonus: "бонус",
    sub: "на вашу бонусную карту — после первой покупки",
    days: "Только 3 дня!",
    cta: "Получить бонус",
    where: (m: number) => `Мы всего в ${m} метрах от вас!`,
    sign: "Нас легко узнать по вывеске",
    us: "Мы здесь",
    you: "Вы здесь",
    meters: "метров",
    how: "Как получить бонус",
    steps: (points: string, channel: string | null) => [
      ["Откройте приложение", "Нажмите кнопку и добавьте приложение на экран телефона"],
      ["Войдите по номеру телефона", channel ? `Номер подтверждается через ${channel} — одна минута` : "Это займёт одну минуту"],
      ["Покажите карту на кассе", `После первой покупки на карту придёт ${points} бонусов`],
    ],
    termsTitle: "Условия",
    opens: (d: number) =>
      d <= 0
        ? "Бонус открывается сразу после первой покупки"
        : d === 1
          ? "Бонус открывается на следующий день после первой покупки"
          : `Бонус открывается через ${ruDays(d)} после первой покупки`,
    redeem: (p: number) => `Бонусами можно оплатить до ${p} % чека`,
    lives: (d: number) => `Бонус действует ${ruDays(d)}`,
    offerTitle: "У нас",
    offer: ["Хлеб на натуральной закваске", "Вкусные торты и десерты", "Свежие булочки каждый день"],
    come: "Не ходите далеко — загляните к нам!",
    wait: "AR AMIR ждёт вас!",
  },
} as const;

const OFFER_ICONS = [Wheat, CakeSlice, Croissant];
const OFFER_PHOTOS = ["/site/hero-loaves.jpg", "/site/chocolate.jpg", "/site/croissant-coffee.jpg"];

export function BonusLanding({ code }: { code: string | null }) {
  const [lang, setLang] = useState<Lang>("kz");
  const [info, setInfo] = useState<ClubInfoDto | null>(null);
  useEffect(() => {
    clubApi.info().then(setInfo).catch(() => setInfo(null));
  }, []);

  const t = T[lang];
  const neighbor = neighborOf(code);
  const p = info?.programme ?? null;
  const points = fmt.format(p && p.welcomeBonusPoints > 0 ? p.welcomeBonusPoints : BONUS.welcomeBonusPoints);
  const channel = info ? (info.whatsapp && info.telegram ? "WhatsApp / Telegram" : info.whatsapp ? "WhatsApp" : info.telegram ? "Telegram" : null) : null;
  const terms = ["1 бонус = 1 ₸", ...(p ? [t.opens(p.welcomeBonusDelayDays), t.redeem(p.maxRedeemPercent), t.lives(p.welcomeBonusDays)] : [t.redeem(BONUS.maxRedeemPercent)])];

  return (
    <div className={`bn ${promoSans.variable} ${promoSerif.variable}`} lang={lang === "kz" ? "kk" : "ru"}>
      <section className="bn-hero">
        <div className="bn-col">
          <header className="bn-top">
            <div className="bn-brand">
              <img src="/site/logo-256.png" alt="" />
              <b>Ar Amir</b>
            </div>
            <div className="bn-lang">
              <button type="button" className={lang === "kz" ? "is-on" : undefined} onClick={() => setLang("kz")}>
                Қаз
              </button>
              <button type="button" className={lang === "ru" ? "is-on" : undefined} onClick={() => setLang("ru")}>
                Рус
              </button>
            </div>
          </header>

          <p className="bn-kicker">{t.kicker}</p>
          <p className="bn-sum">
            {points}
          </p>
          <p className="bn-bonus">{t.bonus}</p>
          <p className="bn-sub">{t.sub}</p>
          <p className="bn-days">{t.days}</p>
          <a className="bn-cta" href="/app">
            {t.cta}
          </a>
        </div>
      </section>

      <section className="bn-sec bn-sec--where">
        <div className="bn-col">
          <h2>{neighbor ? t.where(neighbor.meters) : t.sign}</h2>
          {neighbor ? (
            <div className="bn-fronts">
              <figure className="bn-front">
                <img src={neighbor.photo} alt="" />
                <figcaption>
                  <b>{t.you}</b>
                  <span>{neighbor.name}</span>
                </figcaption>
              </figure>
              <div className="bn-gap" aria-hidden="true">
                <span>{neighbor.meters}</span>
                <small>{t.meters}</small>
                <svg viewBox="0 0 24 8">
                  <path d="M1 4h21M18 1l4 3-4 3" />
                </svg>
              </div>
              <figure className="bn-front bn-front--us">
                <img src={OUR_FRONT_PHOTO} alt="" />
                <figcaption>
                  <b>{t.us}</b>
                  <span>Ар-Амир</span>
                </figcaption>
              </figure>
            </div>
          ) : (
            <img className="bn-sign" src="/site/promo/ar-amir-sign.jpg" alt="" />
          )}
        </div>
      </section>

      <section className="bn-sec">
        <div className="bn-col">
          <h2>{t.how}</h2>
          <ol className="bn-steps">
            {t.steps(points, channel).map(([title, text], i) => (
              <li key={title}>
                <b>{i + 1}</b>
                <div>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </div>
              </li>
            ))}
          </ol>
          <a className="bn-cta bn-cta--dark" href="/app">
            {t.cta}
          </a>

          <h3>{t.termsTitle}</h3>
          <ul className="bn-terms">
            {terms.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bn-sec bn-sec--offer">
        <div className="bn-col">
          <h2>{t.offerTitle}</h2>
          <ul className="bn-offer">
            {t.offer.map((line, i) => {
              const Icon = OFFER_ICONS[i];
              return (
                <li key={line}>
                  <img src={OFFER_PHOTOS[i]} alt="" loading="lazy" />
                  <Icon strokeWidth={1.3} />
                  <span>{line}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="bn-end">
        <div className="bn-col">
          <p className="bn-come">{t.come}</p>
          <p className="bn-wait">{t.wait}</p>
          <a className="bn-cta" href="/app">
            {t.cta}
          </a>
        </div>
      </section>
    </div>
  );
}
