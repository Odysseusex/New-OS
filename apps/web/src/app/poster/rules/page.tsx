"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  LOYALTY_BIRTHDAY_NOTICE_DAYS,
  LOYALTY_BIRTHDAY_REDEEM_AFTER_DAYS,
  LOYALTY_BIRTHDAY_REDEEM_BEFORE_DAYS,
  LOYALTY_MAX_FAMILY_MEMBERS,
  type ClubInfoDto,
} from "@bakery-os/shared";
import { clubApi } from "@/lib/club-api";

// A4 «Правила бонусной программы» to print, laminate and stand by the till (owner, 02.12.2026). Same look as the QR
// poster. Every figure is read live from the programme's settings — a settings change means printing it again.
const APP_URL = "https://ar-amir.com/app";
const num = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const money = (n: number) => `${num.format(n)} ₸`;

function days(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} день`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} дня`;
  return `${n} дней`;
}
function months(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} месяц`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} месяца`;
  return `${n} месяцев`;
}

export default function RulesPage() {
  const [info, setInfo] = useState<ClubInfoDto | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    clubApi
      .info()
      .then(setInfo)
      .catch(() => setFailed(true));
  }, []);
  const p = info?.programme;
  const channel = info?.whatsapp && info.telegram ? "WhatsApp или Telegram" : info?.whatsapp ? "WhatsApp" : "Telegram";

  return (
    <main>
      <div className="pp-bar">
        <button type="button" className="pp-print" onClick={() => window.print()} disabled={!p}>
          Печать
        </button>
      </div>
      {!p && <p className="pr-wait">{failed ? "Не удалось загрузить настройки программы" : "Загрузка…"}</p>}
      {p && (
        <section className="pp-sheet pr-sheet">
          <header className="pr-head">
            <img className="pr-logo" src="/site/app/logo.png" alt="Ar Amir" />
            <div>
              <span className="pp-brand">Ar Amir</span>
              <h1 className="pr-title">Правила бонусной программы</h1>
            </div>
          </header>

          <div className="pr-grid">
            <Rule title="Как стать участником">
              Установите приложение Ar Amir — наведите камеру телефона на код внизу листа. Войдите по номеру телефона
              через {channel}. Участие бесплатное.
            </Rule>

            {p.welcomeBonusPoints > 0 && (
              <Rule title="Приветственный бонус">
                <b>{num.format(p.welcomeBonusPoints)} бонусов</b> за первую покупку. Ими можно оплатить покупки
                {p.welcomeBonusDelayDays > 0 ? (p.welcomeBonusDelayDays === 1 ? " со следующего дня" : ` через ${days(p.welcomeBonusDelayDays)}`) : " сразу"} —
                в течение {days(p.welcomeBonusDays)}.
              </Rule>
            )}

            <Rule title="Начисление">
              С каждой покупки — {p.tiers ? `от ${num.format(p.earnPercent)} до ${num.format(p.tiers.platinum.percent)}%` : `${num.format(p.earnPercent)}%`}{" "}
              суммы бонусами{p.tiers ? ", по вашему уровню" : ""}. Не начисляются на товары по уценке и по купонам, на
              товары других производителей и на часть чека, оплаченную бонусами.
            </Rule>

            <Rule title="Оплата бонусами">
              <b>1 бонус = 1 ₸.</b> Бонусами можно оплатить до {num.format(p.maxRedeemPercent)}% суммы чека. Покажите
              кассиру QR-код из приложения.
            </Rule>

            {p.birthdayBonusPoints > 0 && (
              <Rule title="День рождения">
                <b>{num.format(p.birthdayBonusPoints)} бонусов</b> в подарок — за {days(LOYALTY_BIRTHDAY_REDEEM_BEFORE_DAYS)} до дня
                рождения, действуют {days(p.birthdayBonusDays)}.
                {p.birthdayRedeemPercent > 0 &&
                  ` За ${days(LOYALTY_BIRTHDAY_REDEEM_BEFORE_DAYS)} до и ${days(LOYALTY_BIRTHDAY_REDEEM_AFTER_DAYS)} после — оплата бонусами до ${num.format(p.birthdayRedeemPercent)}% чека.`}{" "}
                На одну карту — до {LOYALTY_MAX_FAMILY_MEMBERS} дней рождения: ваш и близких. Подарок приходит, если
                дата указана не позже чем за {days(LOYALTY_BIRTHDAY_NOTICE_DAYS)}.
              </Rule>
            )}

            <Rule title="Срок действия">
              Бонусы за покупки действуют {months(p.pointsLifetimeMonths)}. О бонусах, которые скоро сгорят, напомним в
              приложении.
            </Rule>

            <Rule title="Возврат товара">
              Бонусы, начисленные за возвращённый товар, списываются. Бонусы, которыми он был оплачен, возвращаются на
              карту.
            </Rule>
          </div>

          {p.tiers && (
            <div className="pr-levels">
              <h2>Уровни</h2>
              <div className="pr-levels-row">
                {(
                  [
                    ["Бронза", p.earnPercent, null],
                    ["Серебро", p.tiers.silver.percent, p.tiers.silver.threshold],
                    ["Золото", p.tiers.gold.percent, p.tiers.gold.threshold],
                    ["Платина", p.tiers.platinum.percent, p.tiers.platinum.threshold],
                  ] as const
                ).map(([name, percent, threshold]) => (
                  <div key={name}>
                    <span>{name}</span>
                    <strong>{num.format(percent)}%</strong>
                    <em>{threshold === null ? "с первой покупки" : `от ${money(threshold)}`}</em>
                  </div>
                ))}
              </div>
              <p>
                Уровень зависит от суммы покупок за последние {days(p.tiers.windowDays)} и сохраняется не меньше{" "}
                {days(p.tiers.holdDays)}.
              </p>
            </div>
          )}

          <footer className="pr-foot">
            <div className="pr-qr">
              <QRCodeSVG
                value={APP_URL}
                size={240}
                level="H"
                marginSize={0}
                bgColor="#ffffff"
                fgColor="#1f1712"
                imageSettings={{ src: "/site/app/icon-192.png", height: 44, width: 44, excavate: true }}
                style={{ width: "30mm", height: "30mm", display: "block" }}
              />
            </div>
            <div className="pr-foot-text">
              <strong>ar-amir.com/app</strong>
              <span>Наведите камеру — приложение с бонусной картой</span>
            </div>
          </footer>
        </section>
      )}
    </main>
  );
}

function Rule({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="pr-rule">
      <b className="pr-n" aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </article>
  );
}
