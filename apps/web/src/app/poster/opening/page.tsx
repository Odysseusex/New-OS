"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { CakeSlice, Croissant, Wheat } from "lucide-react";
import type { ClubInfoDto } from "@bakery-os/shared";
import { clubApi } from "@/lib/club-api";
import { NEIGHBORS, OUR_FRONT_PHOTO, neighborOf, promoUrl } from "@/lib/neighbors";
import { BONUS } from "@/app/ar-amir/site-info";

// A4 poster a neighbouring business stands at its own till: the opening bonus,
// «we are N metres away» with both storefronts as they stand on the street, and a
// QR of its own that opens ar-amir.com/bonus/<code>. The headline lines are the
// owner's Kazakh; the bonus is said as it really works (welcome points on the card
// after the first purchase, not cash handed out — the owner's father objected to
// «сыйлаймыз 5 000 ₸»), with the terms read live from the programme's settings.
// ?k=<neighbour> picks whose storefront is shown, ?look= the colours.
const LOOKS = [
  ["graphite", "Графит"],
  ["white", "Белый"],
  ["espresso", "Шоколад"],
] as const;

const fmt = new Intl.NumberFormat("ru-RU");

function opensFrom(days: number): string {
  if (days <= 0) return "Бірден";
  if (days === 1) return "Келесі күннен бастап";
  return `${days} күннен кейін`;
}

function Poster() {
  const params = useSearchParams();
  const code = (params.get("k") ?? Object.keys(NEIGHBORS)[0]).toLowerCase();
  const neighbor = neighborOf(code);
  const look = LOOKS.some(([key]) => key === params.get("look")) ? (params.get("look") as string) : "graphite";
  const url = promoUrl(neighbor ? code : null);

  const [info, setInfo] = useState<ClubInfoDto | null>(null);
  useEffect(() => {
    clubApi.info().then(setInfo).catch(() => setInfo(null));
  }, []);
  const p = info?.programme;
  const points = fmt.format(p && p.welcomeBonusPoints > 0 ? p.welcomeBonusPoints : BONUS.welcomeBonusPoints);
  const redeem = p?.maxRedeemPercent ?? BONUS.maxRedeemPercent;
  const delay = p?.welcomeBonusDelayDays ?? 1;
  const lives = p?.welcomeBonusDays ?? 10;

  return (
    <main>
      <div className="pp-bar op-bar">
        <div className="op-looks">
          {LOOKS.map(([key, label]) => (
            <a key={key} href={`?k=${code}&look=${key}`} className={key === look ? "is-on" : undefined}>
              {label}
            </a>
          ))}
        </div>
        <button type="button" className="pp-print" onClick={() => window.print()}>
          Печать
        </button>
      </div>

      <section className={`op-sheet op-sheet--${look}`}>
        <header className="op-head">
          <span className="op-mark">
            <img src="/site/promo/logo-wordmark.png" alt="Ar Amir" />
          </span>
          <div className="op-days">Тек 3 күн!</div>
        </header>

        <div className="op-hero">
          <p className="op-kicker">Ашылуымызға орай</p>
          <p className="op-sum">
            {points}
            <span>бонус</span>
          </p>
          <p className="op-sub">бонустық картаңызға — алғашқы сатып алудан кейін</p>
        </div>

        <div className="op-where">
          <h2>
            Біз сізден бар болғаны <b>{neighbor?.meters ?? 20} метр</b> жердеміз!
          </h2>
          <div className={`op-fronts${neighbor ? "" : " op-fronts--one"}`}>
            {neighbor && (
              <>
                <figure className="op-front">
                  <img src={neighbor.photo} alt="" />
                  <figcaption>
                    <b>Сіз осындасыз</b>
                    <span>{neighbor.name}</span>
                  </figcaption>
                </figure>
                <div className="op-gap" aria-hidden="true">
                  <span>{neighbor.meters}</span>
                  <small>метр</small>
                  <svg viewBox="0 0 60 12" preserveAspectRatio="none">
                    <line x1="1" y1="6" x2="52" y2="6" />
                    <polyline points="45,1 53,6 45,11" />
                  </svg>
                </div>
              </>
            )}
            <figure className="op-front op-front--us">
              <img src={OUR_FRONT_PHOTO} alt="" />
              <figcaption>
                <b>Біз осындамыз</b>
                <span>Ар-Амир</span>
              </figcaption>
            </figure>
          </div>
        </div>

        <ul className="op-offer">
          <li>
            <Wheat strokeWidth={1.5} />
            <span>Табиғи ашытқымен дайындалған нан</span>
          </li>
          <li>
            <CakeSlice strokeWidth={1.5} />
            <span>Дәмді торттар мен десерттер</span>
          </li>
          <li>
            <Croissant strokeWidth={1.5} />
            <span>Күнделікті жаңа піскен тоқаштар</span>
          </li>
        </ul>

        <div className="op-get">
          <div className="op-qr">
            <QRCodeSVG
              value={url}
              size={400}
              level="M"
              marginSize={0}
              bgColor="#ffffff"
              fgColor="#111111"
              style={{ width: "40mm", height: "40mm", display: "block" }}
            />
          </div>
          <div className="op-how">
            <p className="op-how-title">Бонусты қалай алуға болады</p>
            <ol>
              <li>
                <b>1</b>
                <span>QR-кодты сканерлеп, Ar Amir қосымшасына тіркеліңіз</span>
              </li>
              <li>
                <b>2</b>
                <span>Алғашқы сатып алудан кейін картаңызға {points} бонус түседі</span>
              </li>
              <li>
                <b>3</b>
                <span>
                  {opensFrom(delay)} чектің {redeem}%-ына дейін бонуспен төлеңіз
                </span>
              </li>
            </ol>
            <p className="op-fine">1 бонус = 1 ₸ · жарамдылық мерзімі — {lives} күн</p>
          </div>
        </div>

        <footer className="op-foot">
          <p className="op-come">Алысқа бармаңыз, бізге соғып кетіңіз!</p>
          <p className="op-wait">AR AMIR сізді күтеді!</p>
        </footer>
      </section>
    </main>
  );
}

export default function OpeningPosterPage() {
  return (
    <Suspense fallback={null}>
      <Poster />
    </Suspense>
  );
}
