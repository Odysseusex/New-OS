"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Bell, Cake, ChevronRight, CreditCard, Gift, Home, LayoutGrid, MapPin, MessageCircle, Percent, QrCode, ShoppingBag, Sparkles, User, Wallet, X } from "lucide-react";

// A design demo: every figure below is an example. Product names and prices are the shop's real ones
// (read 09.12.2026); the photographs are stand-ins until the owner's own are taken.

type Cat = "bread" | "pastry" | "cake";
interface Product {
  id: string;
  name: string;
  price: number;
  cat: Cat;
  text: string;
  /** «Сегодня привезли» — the time the bakers' note reached the shop; null = not today. */
  at: string | null;
  hit?: boolean;
  extra?: string;
}

const IMG = (id: string) => `/site/app/demo/${id}.webp`;
const money = (n: number) => `${new Intl.NumberFormat("ru-RU").format(n)} ₸`;

const PRODUCTS: Product[] = [
  { id: "samsa", name: "Самса говяжья", price: 350, cat: "pastry", at: "11:20", hit: true, text: "Слоёное тесто и сочная начинка. Лучше всего — пока тёплая." },
  { id: "cinnabon", name: "Синнабон «Карамель-пекан»", price: 1200, cat: "pastry", at: "10:05", hit: true, text: "Мягкая булочка с корицей, карамелью и орехом пекан." },
  { id: "honey", name: "Медовый карамельный", price: 4100, cat: "cake", at: "09:50", hit: true, extra: "половинка — 2 200 ₸", text: "Тонкие медовые коржи и карамельный крем." },
  { id: "napoleon", name: "Воздушный наполеон", price: 6500, cat: "cake", at: "09:50", text: "Хрустящие слои и лёгкий заварной крем." },
  { id: "baguette", name: "Багет", price: 350, cat: "bread", at: "09:15", text: "Тонкая хрустящая корочка, воздушный мякиш." },
  { id: "croissant", name: "Круассан классический", price: 550, cat: "pastry", at: "08:30", text: "Слоёный, на сливочном масле." },
  { id: "vatrushka", name: "Ватрушка с вишней", price: 350, cat: "pastry", at: "08:30", text: "Сдобное тесто и вишня." },
  { id: "poppy", name: "Булочка с маком", price: 250, cat: "pastry", at: "08:30", text: "Мягкая сдоба, щедро посыпанная маком." },
  { id: "patyr", name: "Патыр «Юбилейный»", price: 290, cat: "bread", at: "08:10", hit: true, text: "Наш главный хлеб. Румяная корочка с узором." },
  { id: "country", name: "Хлеб «Деревенский»", price: 460, cat: "bread", at: "07:40", text: "Подовый хлеб с плотной корочкой." },
  { id: "borodinsky", name: "Хлеб «Бородинский»", price: 400, cat: "bread", at: "07:40", text: "Ржаной, с кориандром." },
  { id: "cheesecake", name: "Испанский чизкейк", price: 6990, cat: "cake", at: null, extra: "кусочек — 1 300 ₸", text: "Запечённый до карамельной корочки, нежный внутри." },
];

const CATS: { key: Cat | "all"; label: string }[] = [
  { key: "all", label: "Всё" },
  { key: "bread", label: "Хлеб" },
  { key: "pastry", label: "Выпечка" },
  { key: "cake", label: "Торты" },
];

// Counts are the shop's real ones (09.12.2026).
const HOME_CATS: { label: string; count: string; img: string; cat: Cat | "all" }[] = [
  { label: "Хлеб", count: "13 видов", img: "country", cat: "bread" },
  { label: "Выпечка", count: "29 видов", img: "croissant", cat: "pastry" },
  { label: "Торты", count: "36 видов", img: "honey", cat: "cake" },
  { label: "Десерты", count: "14 видов", img: "cheesecake", cat: "all" },
];

// The home screen's showcase: only the most beautiful products, picked by the owner (in the real app — a mark
// «на главный экран» on the product). Cakes first: the shop is a confectionery as much as a bakery.
const SHOWCASE: { id: string; tag: string }[] = [
  { id: "honey", tag: "Кондитерская" },
  { id: "cinnabon", tag: "Кондитерская" },
  { id: "napoleon", tag: "Кондитерская" },
  { id: "croissant", tag: "Пекарня" },
  { id: "cheesecake", tag: "Кондитерская" },
  { id: "patyr", tag: "Пекарня" },
];

type HomeKind = "dark" | "card" | "time";
type Moment = "morning" | "day" | "evening";

// Categories as the catalogue has them (real counts, 09.12.2026).
const MENU_LINES: { label: string; count: number; cat: Cat | "all" }[] = [
  { label: "Торты", count: 36, cat: "cake" },
  { label: "Выпечка", count: 29, cat: "pastry" },
  { label: "Десерты", count: 14, cat: "all" },
  { label: "Хлеб", count: 13, cat: "bread" },
];

// What the customer usually takes (in the real app — from their own checks).
const USUAL = ["patyr", "croissant", "honey"];

// The time of day decides what the home screen offers first: bread in the morning, tea in the afternoon, cake at night.
const MOMENTS: Record<Moment, { eyebrow: string; title: string; ids: string[] }> = {
  morning: { eyebrow: "Утро", title: "Хлеб ещё тёплый", ids: ["patyr", "country", "croissant"] },
  day: { eyebrow: "День", title: "Время чая", ids: ["cinnabon", "vatrushka", "poppy"] },
  evening: { eyebrow: "Вечер", title: "Время торта", ids: ["honey", "napoleon", "cheesecake"] },
};
const momentNow = (): Moment => {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Almaty" }).format(new Date()));
  return h >= 5 && h < 11 ? "morning" : h >= 11 && h < 17 ? "day" : "evening";
};
const byId = (id: string) => PRODUCTS.find((p) => p.id === id)!;

// «Чёрная витрина»: the splash's black and gold carried on — one product at a time on a lit plate.
function DarkHome({ onOpen, onCat, onCard, level }: { onOpen: (p: Product) => void; onCat: (c: Cat | "all") => void; onCard: () => void; level: number }) {
  const items = SHOWCASE.map((s) => ({ ...s, p: byId(s.id) }));
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const held = useRef(false);
  const lv = LEVELS[level];
  const step = () => box.current?.clientWidth || 1;
  useEffect(() => {
    const id = window.setInterval(() => {
      const el = box.current;
      if (!el || held.current) return;
      const next = (Math.round(el.scrollLeft / step()) + 1) % items.length;
      el.scrollTo({ left: next * step(), behavior: "smooth" });
    }, 5000);
    return () => window.clearInterval(id);
  }, [items.length]);
  return (
    <div className="nx-dk">
      <div className="nx-dk__head">
        <b>Ар Амир</b>
        <i />
        <small>Кондитерская · Пекарня</small>
      </div>
      <div
        className="nx-dk__stage"
        ref={box}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / step()))}
        onPointerDown={() => (held.current = true)}
        onPointerUp={() => window.setTimeout(() => (held.current = false), 6000)}
      >
        {items.map(({ p, tag }) => (
          <button type="button" className="nx-dk__slide" key={p.id} onClick={() => onOpen(p)}>
            <span className="nx-dk__plate">
              <img src={IMG(p.id)} alt="" />
            </span>
            <small>{tag}</small>
            <b>{p.name}</b>
            <span className="nx-dk__price">{money(p.price)}</span>
          </button>
        ))}
      </div>
      <div className="nx-dots nx-dots--gold">
        {items.map((s, i) => (
          <i key={s.id} className={i === at ? "is-on" : ""} />
        ))}
      </div>
      <div className="nx-dk__menu">
        {MENU_LINES.map((m) => (
          <button type="button" key={m.label} onClick={() => onCat(m.cat)}>
            <b>{m.label}</b>
            <span>{m.count}</span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <button type="button" className="nx-dk__card" onClick={onCard}>
        <span className="nx-medal" style={{ background: lv.medal, color: lv.ink }}>
          {lv.percent}%
        </span>
        <span>
          <b>{lv.name}</b>
          <small>{new Intl.NumberFormat("ru-RU").format(BALANCE)} баллов</small>
        </span>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

// «Моя карта»: the customer first — their card and balance, what they usually take, then the shop.
function CardHome({ onOpen, onCat, onQr, level }: { onOpen: (p: Product) => void; onCat: (c: Cat | "all") => void; onQr: () => void; level: number }) {
  const lv = LEVELS[level];
  const next = LEVELS[level + 1] ?? null;
  const progress = next ? Math.min(100, Math.round(((SPEND - lv.from) / (next.from - lv.from)) * 100)) : 100;
  return (
    <div className="nx-me">
      <div className="nx-me__hello">
        <small>{new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</small>
        <h1 className="nx-h">Добрый день, Амир</h1>
      </div>
      <div className="nx-me__wallet">
        <LevelCard level={level} onTap={onQr} />
        <div className="nx-me__bal">
          <span>
            <b>{new Intl.NumberFormat("ru-RU").format(BALANCE)}</b>
            <small>баллов</small>
          </span>
          <button type="button" className="nx-me__qr" onClick={onQr}>
            <QrCode size={18} /> QR-код
          </button>
        </div>
        {next && (
          <div className="nx-me__next">
            <span className="nx-bar">
              <i style={{ width: `${progress}%` }} />
            </span>
            <small>
              {next.name} — ещё {money(Math.max(0, next.from - SPEND))}
            </small>
          </div>
        )}
      </div>
      <section className="nx-sec">
        <div className="nx-sec__head">
          <h2 className="nx-h2">Вы часто берёте</h2>
        </div>
        <div className="nx-me__usual">
          {USUAL.map((id) => {
            const p = byId(id);
            return (
              <button type="button" key={id} onClick={() => onOpen(p)}>
                <img src={IMG(id)} alt="" />
                <b>{p.name}</b>
                <span className="nx-price">{money(p.price)}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="nx-sec">
        <div className="nx-sec__head">
          <h2 className="nx-h2">Витрина</h2>
          <button type="button" className="nx-link" onClick={() => onCat("all")}>
            Все 180+
          </button>
        </div>
        <div className="nx-me__cats">
          {HOME_CATS.map((c) => (
            <button type="button" key={c.label} onClick={() => onCat(c.cat)}>
              <img src={IMG(c.img)} alt="" />
              <b>{c.label}</b>
              <small>{c.count.replace(" видов", "")}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

// «Время дня»: the screen changes with the hour; the three moments can be tried by the chips.
function TimeHome({ onOpen, onCat, initial }: { onOpen: (p: Product) => void; onCat: (c: Cat | "all") => void; initial: Moment }) {
  const [m, setM] = useState<Moment>(initial);
  const mo = MOMENTS[m];
  const [first, ...rest] = mo.ids.map(byId);
  return (
    <div className={`nx-tm nx-tm--${m}`}>
      <div className="nx-tm__sky">
        <div className="nx-tm__seg">
          {(["morning", "day", "evening"] as const).map((k) => (
            <button type="button" key={k} className={k === m ? "is-on" : ""} onClick={() => setM(k)}>
              {MOMENTS[k].eyebrow}
            </button>
          ))}
        </div>
        <span className="nx-tm__eyebrow">{mo.eyebrow} в Ар Амир</span>
        <h1 className="nx-tm__title">{mo.title}</h1>
        <button type="button" className="nx-tm__lead" onClick={() => onOpen(first)}>
          <span className="nx-tm__plate">
            <img src={IMG(first.id)} alt="" />
          </span>
          <span className="nx-tm__lead-txt">
            <b>{first.name}</b>
            <span className="nx-price">{money(first.price)}</span>
          </span>
        </button>
        <div className="nx-tm__pair">
          {rest.map((p) => (
            <button type="button" key={p.id} onClick={() => onOpen(p)}>
              <img src={IMG(p.id)} alt="" />
              <span>
                <b>{p.name}</b>
                <span className="nx-price">{money(p.price)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <section className="nx-sec">
        <div className="nx-sec__head">
          <h2 className="nx-h2">Вся витрина</h2>
          <button type="button" className="nx-link" onClick={() => onCat("all")}>
            180+ товаров
          </button>
        </div>
        <div className="nx-me__cats">
          {HOME_CATS.map((c) => (
            <button type="button" key={c.label} onClick={() => onCat(c.cat)}>
              <img src={IMG(c.img)} alt="" />
              <b>{c.label}</b>
              <small>{c.count.replace(" видов", "")}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

const LEVELS = [
  { key: "bronze", name: "Бронза", percent: 2, from: 0, medal: "linear-gradient(135deg,#8a5632,#d9a074 55%,#7a4a2a)", ink: "#fff3e4" },
  { key: "silver", name: "Серебро", percent: 3, from: 30000, medal: "linear-gradient(135deg,#9399a0,#f4f5f6 55%,#878d94)", ink: "#2b2f34" },
  { key: "gold", name: "Золото", percent: 4, from: 75000, medal: "linear-gradient(135deg,#a8791f,#f8e39b 55%,#96690f)", ink: "#3d2a05" },
  { key: "platinum", name: "Платина", percent: 5, from: 150000, medal: "linear-gradient(135deg,#0e0d0c,#4a4541 55%,#080707)", ink: "#e2c48f" },
] as const;

const SPEND = 42600; // the example customer's purchases over the last 90 days
const BALANCE = 1240;
const CARD_DIGITS = "7071234567 482913";

type Tab = "home" | "menu" | "card" | "me";

export default function DemoPage() {
  const [splash, setSplash] = useState(true);
  const [tab, setTab] = useState<Tab>("home");
  const [cat, setCat] = useState<Cat | "all">("all");
  const [open, setOpen] = useState<Product | null>(null);
  const [qr, setQr] = useState(false);
  const [level, setLevel] = useState(1);
  const [lang, setLang] = useState<"kk" | "ru">("ru");
  const [toast, setToast] = useState("");
  const top = useRef<HTMLDivElement>(null);

  const lv = LEVELS[level];
  const next = LEVELS[level + 1] ?? null;
  const say = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2200);
  };
  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const sheet = open || qr;
    document.body.style.overflow = sheet ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open, qr]);

  const list = useMemo(() => PRODUCTS.filter((p) => cat === "all" || p.cat === cat), [cat]);
  // Three home screens to compare: ?home=dark|card|time (dark by default); ?t=morning|day|evening for «Время дня».
  const [home, setHome] = useState<HomeKind>("dark");
  const [moment, setMoment] = useState<Moment>("day");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const h = q.get("home");
    if (h === "card" || h === "time") setHome(h);
    const t = q.get("t");
    setMoment(t === "morning" || t === "day" || t === "evening" ? t : momentNow());
  }, []);
  const toMenu = (c: Cat | "all") => (setCat(c), go("menu"));

  return (
    <div className={`nx-app${tab === "home" && home === "dark" ? " nx-app--dark" : ""}`} ref={top}>
      {splash && (
        <div className="nx-splash" aria-hidden="true" onClick={() => setSplash(false)} onAnimationEnd={(e) => e.target === e.currentTarget && setSplash(false)}>
          <ScoreName />
        </div>
      )}

      {tab === "home" && (
        <div className="nx-screen" key="home">
          {home !== "dark" && (
            <header className="nx-top">
              <div className="nx-brand">
                <img src="/site/app/demo/logo-red.webp" alt="Ar Amir" />
              </div>
              <button type="button" className="nx-icon-btn" aria-label="Уведомления" onClick={() => say("Здесь будут уведомления")}>
                <Bell size={19} strokeWidth={1.8} />
              </button>
            </header>
          )}

          {home === "dark" && <DarkHome onOpen={setOpen} onCat={toMenu} onCard={() => go("card")} level={level} />}
          {home === "card" && <CardHome onOpen={setOpen} onCat={toMenu} onQr={() => setQr(true)} level={level} />}
          {home === "time" && <TimeHome key={moment} onOpen={setOpen} onCat={toMenu} initial={moment} />}

          <section className="nx-sec">
            <a className="nx-tile nx-tile--game" href="/app/igra">
              <Flame />
              <b>Огонёк: 3 недели подряд</b>
              <small>+1 % баллов к каждой покупке, пока горит</small>
            </a>
          </section>

          <section className="nx-sec">
            <div className="nx-shop">
              <span className="nx-row__ic">
                <MapPin size={18} strokeWidth={1.8} />
              </span>
              <span className="nx-row__mid">
                Пекарня и магазин
                <small>Алтын Орда, 4д · пр. Тәуелсіздік, 11</small>
              </span>
            </div>
          </section>

          <p className="nx-note">Демо. Баланс и история — примеры. Фотографии временные: заменим вашими.</p>
        </div>
      )}

      {tab === "menu" && (
        <div className="nx-screen" key="menu">
          <div className="nx-pad">
            <span className="nx-eyebrow">Тәуелсіздік, 11</span>
            <h1 className="nx-h" style={{ marginTop: 8 }}>
              Витрина
            </h1>
          </div>
          <div className="nx-chips">
            {CATS.map((c) => (
              <button type="button" key={c.key} className={`nx-chip${cat === c.key ? " is-on" : ""}`} onClick={() => setCat(c.key)}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="nx-grid">
            {list.map((p) => (
              <button type="button" className="nx-card" key={p.id} onClick={() => setOpen(p)}>
                <div className="nx-card__ph">
                  <img src={IMG(p.id)} alt="" loading="lazy" />
                  {p.hit && <span className="nx-hit">хит</span>}
                  {p.at && (
                    <span className="nx-time">
                      <i />
                      свежее сегодня
                    </span>
                  )}
                </div>
                <b>{p.name}</b>
                <span className="nx-price">
                  {money(p.price)} {p.extra && <small>· {p.extra}</small>}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "card" && (
        <div className="nx-screen nx-pad" key="card">
          <div>
            <span className="nx-eyebrow">Бонусная карта</span>
            <h1 className="nx-h" style={{ marginTop: 8, marginBottom: 18 }}>
              Ваш уровень
            </h1>
          </div>
          <LevelCard level={level} onTap={() => setQr(true)} />
          <div className="nx-lvls">
            {LEVELS.map((l, i) => (
              <button type="button" key={l.key} className={i === level ? "is-on" : ""} onClick={() => setLevel(i)}>
                {l.name}
                <small>{l.percent} %</small>
              </button>
            ))}
          </div>
          <div className="nx-bal">
            <div>
              <small>На счёте</small>
              <b>{new Intl.NumberFormat("ru-RU").format(BALANCE)}</b>
            </div>
            <span className="nx-pill">
              <Wallet size={14} /> 1 балл = 1 ₸
            </span>
          </div>
          <div className="nx-next">
            <b>{next ? `До уровня «${next.name}» — ${money(Math.max(0, next.from - SPEND))}` : "У вас высший уровень"}</b>
            <div className="nx-bar">
              <i style={{ width: `${next ? Math.min(100, Math.max(6, Math.round(((SPEND - lv.from) / (next.from - lv.from)) * 100))) : 100}%` }} />
            </div>
            <small>{next ? `С «${next.name}» — ${next.percent} % баллами с каждой покупки` : "5 % баллами с каждой покупки"}</small>
          </div>
          <div className="nx-list" style={{ marginTop: 14 }}>
            <Row icon={<Percent size={17} />} title={`${lv.percent} % баллами`} sub="с каждой покупки" />
            <Row icon={<ShoppingBag size={17} />} title="До 30 % чека" sub="можно оплатить баллами" />
            <Row icon={<Gift size={17} />} title="5 000 баллов" sub="в подарок ко дню рождения" />
          </div>
          <h2 className="nx-h2" style={{ marginTop: 30 }}>
            История
          </h2>
          <div className="nx-list">
            <Row icon={<ShoppingBag size={17} />} title="Покупка · 1 300 ₸" sub="сегодня, 13:42" end="+39" plus />
            <Row icon={<Wallet size={17} />} title="Оплата баллами" sub="6 декабря" end="−300" />
            <Row icon={<Gift size={17} />} title="День рождения" sub="29 ноября" end="+5 000" plus />
          </div>
        </div>
      )}

      {tab === "me" && (
        <div className="nx-screen nx-pad" key="me">
          <div>
            <span className="nx-eyebrow">Профиль</span>
            <h1 className="nx-h" style={{ marginTop: 8 }}>
              Амир
            </h1>
            <p style={{ marginTop: 6, color: "var(--nx-muted)" }}>+7 707 123 45 67</p>
          </div>
          <div className="nx-list" style={{ marginTop: 20 }}>
            <Row icon={<Cake size={17} />} title="Дни рождения" sub="Вы и близкие — до 8 дат" end="2" />
            <Row icon={<Bell size={17} />} title="Уведомления" sub="Баллы, свежая выпечка, подарки" end="Вкл." />
            <Row icon={<MessageCircle size={17} />} title="Чат с пекарней" sub="Ответим на вопрос" />
            <div className="nx-row">
              <span className="nx-row__ic">
                <Sparkles size={17} />
              </span>
              <span className="nx-row__mid">Язык</span>
              <span className="nx-seg">
                <button type="button" className={lang === "kk" ? "is-on" : ""} onClick={() => (setLang("kk"), say("Қазақша нұсқасы — келесі қадам"))}>
                  Қазақша
                </button>
                <button type="button" className={lang === "ru" ? "is-on" : ""} onClick={() => setLang("ru")}>
                  Русский
                </button>
              </span>
            </div>
          </div>
        </div>
      )}

      {tab !== "card" && !(tab === "home" && home === "card") && (
      <button type="button" className="nx-fab" onClick={() => setQr(true)} aria-label="Показать QR-код карты">
        <span className="nx-fab__qr">
          <QrCode size={21} strokeWidth={1.9} />
        </span>
        <span>
          <b>{new Intl.NumberFormat("ru-RU").format(BALANCE)}</b>
          <small>баллов</small>
        </span>
      </button>
      )}

      <nav className="nx-tabs">
        {(
          [
            ["home", "Главная", Home],
            ["menu", "Витрина", LayoutGrid],
            ["card", "Карта", CreditCard],
            ["me", "Профиль", User],
          ] as const
        ).map(([key, label, Icon]) => (
          <button type="button" key={key} className={tab === key ? "is-on" : ""} onClick={() => go(key)}>
            <Icon size={22} strokeWidth={tab === key ? 2.1 : 1.7} />
            {label}
          </button>
        ))}
      </nav>

      {open && (
        <>
          <div className="nx-veil" onClick={() => setOpen(null)} />
          <div className="nx-sheet" role="dialog" aria-label={open.name}>
            <button type="button" className="nx-x" onClick={() => setOpen(null)} aria-label="Закрыть">
              <X size={18} />
            </button>
            <div className="nx-pd__ph">
              <img src={IMG(open.id)} alt="" />
            </div>
            <div className="nx-pd">
              <h2 className="nx-h">{open.name}</h2>
              <div className="nx-pd__row">
                <span className="nx-price">{money(open.price)}</span>
                <span className="nx-pill">+{Math.round((open.price * lv.percent) / 100)} баллов</span>
                {open.extra && <small style={{ color: "var(--nx-muted)" }}>{open.extra}</small>}
              </div>
              <p>{open.text}</p>
              {open.at ? (
                <div className="nx-fresh">
                  <i className="nx-live" />
                  Свежее — привезли сегодня
                </div>
              ) : (
                <div className="nx-fresh nx-fresh--no">Сегодня ещё не привозили</div>
              )}
              <button type="button" className="nx-btn" onClick={() => (setOpen(null), setQr(true))}>
                <QrCode size={19} /> Показать карту на кассе
              </button>
            </div>
          </div>
        </>
      )}

      {qr && (
        <>
          <div className="nx-veil" onClick={() => setQr(false)} />
          <div className="nx-sheet" role="dialog" aria-label="Бонусная карта">
            <button type="button" className="nx-x" onClick={() => setQr(false)} aria-label="Закрыть">
              <X size={18} />
            </button>
            <div className="nx-qr">
              <div className="nx-qr__mini">
                <span className="nx-medal" style={{ background: lv.medal, color: lv.ink }}>
                  {lv.percent}%
                </span>
                <div>
                  <h2 className="nx-h2">Покажите кассиру</h2>
                  <small style={{ color: "var(--nx-muted)" }}>
                    {lv.name} · {new Intl.NumberFormat("ru-RU").format(BALANCE)} баллов
                  </small>
                </div>
              </div>
              <div className="nx-qr__box">
                <QRCodeSVG value={CARD_DIGITS.replace(/\s/g, "")} size={232} level="M" marginSize={0} fgColor="#2a1c13" />
                <code>{CARD_DIGITS}</code>
                <small>Код обновляется сам — снимок экрана не подойдёт</small>
              </div>
              <div className="nx-list" style={{ marginTop: 14 }}>
                <Row icon={<Percent size={17} />} title={`Начислим ${lv.percent} %`} sub="с этой покупки" />
                <Row icon={<Wallet size={17} />} title="Баллами — до 30 % чека" sub={`у вас ${new Intl.NumberFormat("ru-RU").format(BALANCE)}`} />
              </div>
            </div>
          </div>
        </>
      )}

      {toast && <div className="nx-toast">{toast}</div>}
    </div>
  );
}

function Row({ icon, title, sub, end, plus }: { icon: React.ReactNode; title: string; sub?: string; end?: string; plus?: boolean }) {
  return (
    <div className="nx-row">
      <span className="nx-row__ic">{icon}</span>
      <span className="nx-row__mid">
        {title}
        {sub && <small>{sub}</small>}
      </span>
      {end && <span className={`nx-row__end${plus ? " is-plus" : ""}`}>{end}</span>}
    </div>
  );
}

// The splash: a baker's score on black. A gold cut slashes across like a blade on dough, glows open like a crust
// in the oven, then settles into a thin line under the name. Drawn on a canvas as a function of time.
function ScoreName() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    x.scale(dpr, dpr);
    const family = getComputedStyle(c).getPropertyValue("--nx-serif").trim() || "Georgia, serif";
    const sans = getComputedStyle(c).getPropertyValue("--nx-sans").trim() || "system-ui, sans-serif";
    const size = Math.min(60, W * 0.155);
    const FONT = `600 ${size}px ${family}`;
    const TAG_FONT = `600 10.5px ${sans}`;
    const CY = H * 0.47;
    const cl = (v: number) => Math.max(0, Math.min(1, v));
    const eo = (q: number) => 1 - Math.pow(1 - q, 3);
    const eio = (q: number) => (q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2);
    const curve = (q: number, k: number): [number, number] => {
      const x0 = W * 0.18;
      const x1 = W * 0.82;
      const y0 = CY + 30;
      const ym = CY - 10;
      return [x0 + (x1 - x0) * q, (1 - k) * (y0 + (ym - y0) * 4 * q * (1 - q)) + k * (CY + 6)];
    };
    const frame = (t: number) => {
      x.fillStyle = "#0a0806";
      x.fillRect(0, 0, W, H);
      const vg = x.createRadialGradient(W / 2, CY, 0, W / 2, CY, W * 0.9);
      vg.addColorStop(0, "rgba(40,26,16,.55)");
      vg.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = vg;
      x.fillRect(0, 0, W, H);
      const draw = eio(cl(t / 0.42));
      const open = Math.sin(Math.PI * cl((t - 0.35) / 0.8));
      const settle = eio(cl((t - 0.95) / 0.6));
      if (t > 0.3) {
        const gl = open * (1 - settle);
        const g = x.createRadialGradient(W / 2, CY + 12, 0, W / 2, CY + 12, W * 0.6);
        g.addColorStop(0, `rgba(255,170,70,${0.35 * gl})`);
        g.addColorStop(1, "rgba(255,140,40,0)");
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
      }
      // the cut: a lens between two curves, thickest in the middle
      const shrink = 1 - 0.45 * settle;
      const top: [number, number][] = [];
      const bot: [number, number][] = [];
      for (let i = 0; i <= 80; i++) {
        const q = i / 80;
        if (q > draw) break;
        const [px, py] = curve(0.5 + (q - 0.5) * shrink, settle);
        const th = (1.2 + 9 * open * (1 - settle)) * Math.sin(Math.PI * q);
        top.push([px, py - th]);
        bot.push([px, py + th]);
      }
      if (top.length > 1) {
        x.save();
        x.shadowColor = "rgba(255,180,80,.9)";
        x.shadowBlur = 14 + 30 * open * (1 - settle);
        const g = x.createLinearGradient(0, CY - 30, 0, CY + 40);
        g.addColorStop(0, "#fff1c9");
        g.addColorStop(0.5, "#f0b551");
        g.addColorStop(1, "#b86b18");
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(top[0][0], top[0][1]);
        for (const p of top) x.lineTo(p[0], p[1]);
        for (let i = bot.length - 1; i >= 0; i--) x.lineTo(bot[i][0], bot[i][1]);
        x.closePath();
        x.fill();
        x.restore();
      }
      // the name rises out of a blur, a warm glint crosses it once
      const q = cl((t - 1.05) / 0.9);
      if (q > 0) {
        x.save();
        x.font = FONT;
        x.textAlign = "center";
        x.globalAlpha = eo(q);
        x.filter = `blur(${(1 - eo(q)) * 8}px)`;
        const sh = cl((t - 1.75) / 1.1);
        if (sh > 0 && sh < 1) {
          const gx = -200 + (W + 400) * eio(sh);
          const g = x.createLinearGradient(gx - 90, 0, gx + 90, 0);
          g.addColorStop(0, "#f3e3c4");
          g.addColorStop(0.5, "#ffe3a1");
          g.addColorStop(1, "#f3e3c4");
          x.fillStyle = g;
        } else x.fillStyle = "#f3e3c4";
        x.fillText("Ар Амир", W / 2, CY - 16 + 14 * (1 - eo(q)));
        x.restore();
      }
      const tq = cl((t - 1.6) / 0.8);
      if (tq > 0) {
        x.save();
        x.font = TAG_FONT;
        x.textAlign = "center";
        (x as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${4.4 + 3 * (1 - eo(tq))}px`;
        x.globalAlpha = eo(tq);
        x.fillStyle = "#c9a467";
        x.fillText("ДӘСТҮРЛІ НАУБАЙХАНА", W / 2, CY + 34);
        x.restore();
      }
    };
    let raf = 0;
    let stopped = false;
    document.fonts
      .load(FONT, "Ар Амир")
      .catch(() => undefined)
      .then(() => {
        if (stopped) return;
        const t0 = performance.now();
        const loop = (now: number) => {
          frame((now - t0) / 1000);
          if (!stopped && now - t0 < 4000) raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      });
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas className="nx-splash__sugar" ref={ref} />;
}

// The level card: brushed metal, a slow passing light, and a slight tilt under the finger.
function LevelCard({ level, onTap }: { level: number; onTap: () => void }) {
  const lv = LEVELS[level];
  const ref = useRef<HTMLDivElement>(null);
  const tilt = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${x * 9}deg`);
    el.style.setProperty("--rx", `${-y * 9}deg`);
  };
  const rest = () => {
    ref.current?.style.setProperty("--ry", "0deg");
    ref.current?.style.setProperty("--rx", "0deg");
  };
  return (
    <div
      role="button"
      tabIndex={0}
      ref={ref}
      key={lv.key}
      className={`nx-lc nx-lc--${lv.key}`}
      onPointerMove={tilt}
      onPointerLeave={rest}
      onPointerUp={rest}
      onClick={onTap}
    >
      <span className="nx-lc__in">
        <span className="nx-lc__top">
          <span className="nx-lc__brand">
            Ар Амир
            <small>Дәстүрлі наубайхана</small>
          </span>
          <span className="nx-lc__lvl">{lv.name}</span>
        </span>
        <span className="nx-lc__bot">
          <span className="nx-lc__name">
            Участник
            <b>АМИР</b>
          </span>
          <span className="nx-lc__pct">
            {lv.percent}%<small>баллами</small>
          </span>
        </span>
      </span>
    </div>
  );
}

function Flame() {
  return (
    <svg className="nx-flame" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 4c4 10 16 15 16 31a16 16 0 0 1-32 0c0-7 4-11 7-15 1 5 3 7 5 8 0-9 1-17 4-24z" fill="#fff3d6" />
      <path d="M32 26c3 6 8 8 8 15a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 4 2 5 0-5 0-8 2-12z" fill="#ffb347" />
    </svg>
  );
}
