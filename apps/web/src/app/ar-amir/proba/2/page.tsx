/* eslint-disable @next/next/no-img-element */
import { Appear, Embers, Rise, Scene, Spotlight, Words } from "../_lib/motion";
import { TrialBar } from "../_lib/back";
import { BONUS, SITE_INFO } from "../../site-info";

// Trial 02 «Печь»: dark and warm. Sparks rise, a spot of light shows the oven
// where the finger moves, then a loaf grows from a small window to the whole screen.

const ITEMS = [
  { img: "/site/baguettes.jpg", name: "Багеты", note: "Хрустящая корочка" },
  { img: "/site/croissant-cream.jpg", name: "Круассаны", note: "Слой за слоем" },
  { img: "/site/chocolate.jpg", name: "Торты", note: "Для праздника и без повода" },
];

export default function TrialOven() {
  const address = SITE_INFO.locations[0]?.address.split("\n")[0] ?? "";
  return (
    <main className="v2">
      <TrialBar dark label="02 · Печь" />

      <Spotlight className="v2-hero">
        <img className="v2-hero-photo" src="/site/oven.jpg" alt="" aria-hidden />
        <div className="v2-hero-dim" />
        <Embers className="v2-embers" />
        <div className="v2-hero-text">
          <p className="v2-kicker pr-fade" style={{ animationDelay: "0.2s" }}>
            Ар Амир · Дәстүрлі наубайхана
          </p>
          <h1>
            <Rise text="Хлеб," delay={0.5} step={0.06} />
            <br />
            <em>
              <Rise text="который помнит огонь" delay={0.85} step={0.035} />
            </em>
          </h1>
        </div>
        <div className="v2-hint pr-fade" style={{ animationDelay: "2s" }}>
          Проведите пальцем по экрану
        </div>
      </Spotlight>

      <Scene className="v2-grow">
        <div className="pr-sticky">
          <div className="v2-grow-frame">
            <img src="/site/hero-loaves.jpg" alt="Хлеб из нашей печи" />
          </div>
          <p className="v2-grow-a">Каждое утро</p>
          <p className="v2-grow-b">
            <em>из нашей печи</em>
          </p>
        </div>
      </Scene>

      <section className="v2-words">
        <Words
          className="v2-words-text"
          text="Тесто на натуральных дрожжах. Печь разогревается до рассвета. Поэтому наш хлеб пахнет так, как пах в детстве."
        />
      </section>

      <section className="v2-items">
        {ITEMS.map((it, i) => (
          <Appear key={it.name} className="v2-item" delay={i * 0.08}>
            <div className="v2-item-img">
              <img src={it.img} alt={it.name} />
            </div>
            <div className="v2-item-text">
              <span>0{i + 1}</span>
              <h3>{it.name}</h3>
              <p>{it.note}</p>
            </div>
          </Appear>
        ))}
      </section>

      <section className="v2-end">
        <Embers className="v2-embers v2-embers--end" />
        <Appear className="v2-end-inner">
          <p className="v2-kicker">Бонусная карта</p>
          <p className="v2-end-sum">
            {BONUS.welcomeBonusPoints.toLocaleString("ru-RU").replace(/\u00a0/g, " ")} ₸
          </p>
          <p className="v2-end-text">за первую покупку в приложении</p>
          <a className="v2-btn" href="/app">
            Получить карту
          </a>
          <p className="v2-end-address">{address}</p>
        </Appear>
      </section>
    </main>
  );
}
