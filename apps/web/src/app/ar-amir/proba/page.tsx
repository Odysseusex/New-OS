import Link from "next/link";

const TRIALS = [
  { href: "/ar-amir/proba/1", n: "01", name: "Утро", note: "Светлый, журнальный. Фото раскрываются при прокрутке, история хлеба по шагам, лента товаров вбок." },
  { href: "/ar-amir/proba/2", n: "02", name: "Печь", note: "Тёмный, тёплый. Искры, свет следует за пальцем, хлеб вырастает на весь экран." },
  { href: "/ar-amir/proba/3", n: "03", name: "Слои", note: "Смелый, цветной. Бегущие слова, карточки ложатся слоями, как тесто круассана." },
];

export default function ProbaIndex() {
  return (
    <main className="pr-index">
      <p className="pr-index-kicker">Ар Амир · пробы нового сайта</p>
      <h1>Выберите вариант</h1>
      <ul>
        {TRIALS.map((t) => (
          <li key={t.href}>
            <Link href={t.href}>
              <span className="pr-index-n">{t.n}</span>
              <span className="pr-index-name">{t.name}</span>
              <span className="pr-index-note">{t.note}</span>
              <span className="pr-index-arrow">→</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="pr-index-foot">Смотрите на телефоне и листайте вниз — всё самое интересное в движении.</p>
    </main>
  );
}
