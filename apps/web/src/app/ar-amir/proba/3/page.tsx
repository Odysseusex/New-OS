/* eslint-disable @next/next/no-img-element */
import { Appear, Counter, Scene } from "../_lib/motion";
import { TrialBar } from "../_lib/back";
import { BONUS, SITE_INFO } from "../../site-info";

// Trial 03 «Слои»: bold colour. Lines of words run in opposite directions and speed
// up with the scroll, a photo turns inside a ring of text, cards lie down in layers.

const LINES = ["Хлеб · Багеты · Батоны ·", "Торты · Десерты · Пирожные ·", "Круассаны · Булочки · Самса ·"];

const CARDS = [
  { img: "/site/hero-loaves.jpg", name: "Хлеб", note: "Каждый день, с утра", color: "#f3e3c9" },
  { img: "/site/croissant-coffee.jpg", name: "Круассаны", note: "Слой за слоем", color: "#e9c9a3" },
  { img: "/site/chocolate.jpg", name: "Торты", note: "К празднику и просто так", color: "#d99a73" },
  { img: "/site/baguettes.jpg", name: "Багеты", note: "Хрустят, как надо", color: "#c46a43" },
];

export default function TrialLayers() {
  const address = SITE_INFO.locations[0]?.address.split("\n")[0] ?? "";
  return (
    <main className="v3">
      <TrialBar label="03 · Слои" />

      <Scene className="v3-hero">
        <div className="v3-lines" aria-hidden>
          {LINES.map((l, i) => (
            <div key={l} className={`v3-line v3-line--${i}`}>
              <div className="v3-line-run">
                <span>{l} {l} {l} </span>
                <span>{l} {l} {l} </span>
              </div>
            </div>
          ))}
        </div>
        <div className="v3-badge">
          <svg viewBox="0 0 200 200" className="v3-ring" aria-hidden>
            <defs>
              <path id="v3-circle" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" />
            </defs>
            <text>
              <textPath href="#v3-circle">АР АМИР · ДӘСТҮРЛІ НАУБАЙХАНА · АКТОБЕ · </textPath>
            </text>
          </svg>
          <img src="/site/croissant-cup.jpg" alt="Круассан и кофе" />
        </div>
        <h1 className="v3-title">
          Ар Амир
          <span>Пекарня, которая печёт каждое утро</span>
        </h1>
      </Scene>

      <section className="v3-stack">
        {CARDS.map((c, i) => (
          <article key={c.name} className="v3-card" style={{ background: c.color, top: `calc(12svh + ${i * 1.6}rem)` }}>
            <div className="v3-card-text">
              <span className="v3-card-n">0{i + 1} / 0{CARDS.length}</span>
              <h2>{c.name}</h2>
              <p>{c.note}</p>
            </div>
            <div className="v3-card-img">
              <img src={c.img} alt={c.name} />
            </div>
          </article>
        ))}
      </section>

      <section className="v3-bonus">
        <Appear>
          <p className="v3-bonus-kicker">Бонус за первую покупку</p>
          <p className="v3-bonus-sum">
            <Counter to={BONUS.welcomeBonusPoints} />
            <span>₸</span>
          </p>
          <div className="v3-bonus-row">
            <p>
              от {BONUS.earnPercent} до {BONUS.maxEarnPercent} % баллами
              <br />с каждой покупки
            </p>
            <a className="v3-btn" href="/app">
              Получить карту →
            </a>
          </div>
        </Appear>
      </section>

      <footer className="v3-foot">
        <p>{address}</p>
        <p>Ар Амир · {new Date().getFullYear()}</p>
      </footer>
    </main>
  );
}
