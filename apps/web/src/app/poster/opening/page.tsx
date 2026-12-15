"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { CakeSlice, Croissant, Wheat } from "lucide-react";
import { NEIGHBORS, OUR_FRONT_PHOTO, neighborOf, promoUrl } from "@/lib/neighbors";

// A4 poster a neighbouring business stands at its own till: the opening bonus,
// «we are 10 metres away» with both storefronts, and a QR of its own that opens
// ar-amir.com/bonus/<code>. The Kazakh wording is the owner's, word for word.
// ?k=<neighbour> picks whose storefront is shown, ?look= the colours.
const LOOKS = [
  ["graphite", "Графит"],
  ["white", "Белый"],
  ["espresso", "Шоколад"],
] as const;

function Poster() {
  const params = useSearchParams();
  const code = (params.get("k") ?? Object.keys(NEIGHBORS)[0]).toLowerCase();
  const neighbor = neighborOf(code);
  const look = LOOKS.some(([key]) => key === params.get("look")) ? (params.get("look") as string) : "graphite";
  const url = promoUrl(neighbor ? code : null);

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
          <div className="op-brand">
            <span className="op-mark">
              <img src="/site/promo/logo-wordmark.png" alt="Ar Amir" />
            </span>
            <span className="op-tag">
              дәстүрлі
              <br />
              наубайхана дүкені
            </span>
          </div>
          <div className="op-days">Тек 3 күн!</div>
        </header>

        <div className="op-hero">
          <p className="op-kicker">Ашылуымызға орай</p>
          <p className="op-sum">
            5 000<i>₸</i>
          </p>
          <p className="op-bonus">бонус</p>
          <p className="op-sub">Әрбір сатып алушыға 5 000 ₸ бонус сыйлаймыз!</p>
        </div>

        <div className="op-where">
          <h2>
            Біз сізден бар болғаны <b>{neighbor?.meters ?? 10} метр</b> жердеміз!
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
                  <span>
                    {neighbor.meters}
                    <small>метр</small>
                  </span>
                  <svg viewBox="0 0 60 12" preserveAspectRatio="none">
                    <line x1="1" y1="6" x2="52" y2="6" />
                    <polyline points="46,1.5 53,6 46,10.5" />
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
            <Wheat strokeWidth={1.2} />
            <span>Табиғи ашытқымен дайындалған нан</span>
          </li>
          <li>
            <CakeSlice strokeWidth={1.2} />
            <span>Дәмді торттар мен десерттер</span>
          </li>
          <li>
            <Croissant strokeWidth={1.2} />
            <span>Күнделікті жаңа піскен тоқаштар</span>
          </li>
        </ul>

        <footer className="op-foot">
          <div className="op-qr">
            <QRCodeSVG
              value={url}
              size={400}
              level="M"
              marginSize={0}
              bgColor="#ffffff"
              fgColor="#111111"
              style={{ width: "38mm", height: "38mm", display: "block" }}
            />
          </div>
          <div className="op-call">
            <p className="op-scan">Бонусты алу үшін камераны QR-кодқа бағыттаңыз</p>
            <p className="op-come">Алысқа бармаңыз, бізге соғып кетіңіз!</p>
            <p className="op-wait">AR AMIR сізді күтеді!</p>
          </div>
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
