/* eslint-disable @next/next/no-img-element */
import { Appear, HTrack, Rise, Scene, Steps, Words } from "../_lib/motion";
import { TrialBar } from "../_lib/back";
import { BONUS, SITE_INFO } from "../../site-info";

// Trial 01 «Утро»: light, editorial. The name rises letter by letter, a narrow
// photo opens to the whole screen, the bread's way in three steps, products in a
// strip that moves sideways.

const STEPS = [
  { n: "01", title: "Замес", text: "Мука, вода, соль и натуральные дрожжи.", img: "/site/kneading.jpg" },
  { n: "02", title: "Печь", text: "Жар, пар и золотая корочка.", img: "/site/oven.jpg" },
  { n: "03", title: "На полке", text: "Ещё тёплый — к вашему столу.", img: "/site/baguette-basket.jpg" },
];

const PRODUCTS = [
  { img: "/site/baguettes.jpg", name: "Багеты" },
  { img: "/site/croissant-coffee.jpg", name: "Круассаны" },
  { img: "/site/croissant-cream.jpg", name: "Выпечка с кремом" },
  { img: "/site/hero-loaves.jpg", name: "Хлеб" },
  { img: "/site/chocolate.jpg", name: "Шоколадное" },
  { img: "/site/croissant-cup.jpg", name: "С собой" },
];

export default function TrialMorning() {
  const address = SITE_INFO.locations[0]?.address.split("\n")[0] ?? "";
  return (
    <main className="v1">
      <TrialBar label="01 · Утро" />

      <section className="v1-hero">
        <p className="v1-kicker">
          <span className="pr-fade" style={{ animationDelay: "0.1s" }}>Дәстүрлі наубайхана</span>
          <span className="pr-fade" style={{ animationDelay: "0.25s" }}>Актобе</span>
        </p>
        <h1 className="v1-name">
          <Rise text="Ар Амир" delay={0.35} step={0.07} />
        </h1>
        <p className="v1-lead pr-fade" style={{ animationDelay: "1.1s" }}>
          Хлеб, выпечка и торты, <em>которые пекут каждое утро</em>
        </p>
        <div className="v1-scroll pr-fade" style={{ animationDelay: "1.5s" }}>
          <span />
          Листайте
        </div>
      </section>

      <Scene className="v1-open">
        <div className="pr-sticky">
          <div className="v1-open-frame">
            <img src="/site/hero-loaves.jpg" alt="Свежий хлеб на столе" />
          </div>
          <h2 className="v1-open-title">
            Свежее
            <br />
            <em>каждое утро</em>
          </h2>
        </div>
      </Scene>

      <section className="v1-words">
        <Words
          className="v1-words-text"
          text="Каждый батон, каждый круассан и каждый торт мы печём сами — в своём цехе, рано утром, пока город спит."
        />
      </section>

      <Steps count={3} className="v1-steps">
        <div className="pr-sticky v1-steps-inner">
          <div className="v1-steps-media">
            {STEPS.map((s, i) => (
              <img key={s.n} src={s.img} alt="" data-k={i} />
            ))}
          </div>
          <div className="v1-steps-text">
            <div className="v1-steps-bar">
              <span />
            </div>
            {STEPS.map((s, i) => (
              <div key={s.n} className="v1-step" data-k={i}>
                <span className="v1-step-n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </Steps>

      <HTrack className="v1-shelf" trackClassName="v1-shelf-track">
        <div className="v1-shelf-head">
          <span className="v1-kicker-s">Наша витрина</span>
          <h2>
            Что
            <br />
            <em>сегодня</em>
            <br />
            на полке
          </h2>
        </div>
        {PRODUCTS.map((p, i) => (
          <figure key={p.name} className="v1-card" style={{ marginTop: i % 2 ? "8svh" : 0 }}>
            <div className="v1-card-img">
              <img src={p.img} alt={p.name} />
            </div>
            <figcaption>
              <span>{String(i + 1).padStart(2, "0")}</span>
              {p.name}
            </figcaption>
          </figure>
        ))}
      </HTrack>

      <section className="v1-end">
        <Appear>
          <p className="v1-kicker-s">Бонусная карта</p>
          <p className="v1-end-sum">
            {BONUS.welcomeBonusPoints.toLocaleString("ru-RU").replace(/\u00a0/g, " ")} <span>₸</span>
          </p>
          <p className="v1-end-text">за первую покупку в приложении Ар Амир</p>
          <a className="v1-btn" href="/app">
            Получить карту
          </a>
        </Appear>
        <Appear delay={0.15} className="v1-end-address">
          <span className="v1-kicker-s">Ждём вас</span>
          <p>{address}</p>
        </Appear>
      </section>
    </main>
  );
}
