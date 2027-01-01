"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { Bell, BellRing, Cake, ChevronRight, CreditCard, Gift, Home, LayoutGrid, MapPin, MessageCircle, Percent, QrCode, ScrollText, Search, Send, ShoppingBag, Sparkles, User, CookingPot, Wallet, X } from "lucide-react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";
import { deliver, fmt, ingredient, LEVEL_PERCENT, nextStep, pointsWord, readyStep, recipeOf, STARS_GIFT, useDemo, weeksWord, type Bake, type DemoState, toBuy } from "@/components/game/demo-state";
import { Fire, IconDefs } from "../igra/icons";
import { builtOf, inHand, readProgress, room } from "../igra/m3/progress";
import { Stand } from "../igra/stand";
import { Sheet } from "./sheet";
import { PRODUCTS, SECTIONS, SHOWCASE, type Product, type Section } from "./products";

// A design demo of the new customer app: the customer, the balance and the history are invented. Product names, prices
// and photographs are the shop's own (prices of Тәуелсіздік read 26.12.2026; photographs: docs/PRODUCT-PHOTOS.md).

const photo = (id: string, size: "" | "-s" | "-hero" = "") => `/site/app/photo/${id}${size}.webp`;
const money = (n: number) => `${fmt(n)}\u00a0₸`;

const LEVELS = [
  { key: "bronze", name: "Бронза", percent: 2, from: 0, medal: "linear-gradient(135deg,#8a5632,#d9a074 55%,#7a4a2a)", ink: "#fff3e4" },
  { key: "silver", name: "Серебро", percent: 3, from: 30000, medal: "linear-gradient(135deg,#9399a0,#f4f5f6 55%,#878d94)", ink: "#2b2f34" },
  { key: "gold", name: "Золото", percent: 4, from: 75000, medal: "linear-gradient(135deg,#a8791f,#f8e39b 55%,#96690f)", ink: "#3d2a05" },
  { key: "platinum", name: "Платина", percent: 5, from: 150000, medal: "linear-gradient(135deg,#0e0d0c,#4a4541 55%,#080707)", ink: "#e2c48f" },
] as const;
const MINE = LEVELS.findIndex((l) => l.percent === LEVEL_PERCENT);
const SPEND = 42600; // the example customer's purchases over the last 90 days
const CARD_DIGITS = "7071234567 482913";

type Tab = "home" | "menu" | "card" | "me";
type Info = null | "bell" | "birthdays" | "chat" | "rules" | "shops";
const greeting = () => {
  const h = new Date(Date.now() + 5 * 3_600_000).getUTCHours();
  return h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
};

// The splash plays once per opening of the app, not on every return from the game.
let splashSeen = false;
let bellSeen = false;

export default function DemoPage() {
  const { state } = useDemo();
  const [splash, setSplash] = useState(!splashSeen);
  const [hello, setHello] = useState("Здравствуйте");
  const [tab, setTab] = useState<Tab>("home");
  const [section, setSection] = useState<Section | "all">("all");
  const [open, setOpen] = useState<Product | null>(null);
  const [qr, setQr] = useState(false);
  const [info, setInfo] = useState<Info>(null);
  const [level, setLevel] = useState<number>(MINE);
  const [unread, setUnread] = useState(!bellSeen);

  useEffect(() => setHello(greeting()), []);
  const endSplash = () => {
    splashSeen = true;
    setSplash(false);
  };
  useEffect(() => {
    if (!splash) return;
    const t = window.setTimeout(endSplash, 3500); // never leave a black screen if the animation event is lost
    return () => window.clearTimeout(t);
  }, [splash]);

  const openBell = () => {
    bellSeen = true;
    setInfo("bell");
    setUnread(false);
  };
  const go = (t: Tab) => {
    setTab(t);
    setLevel(MINE);
    window.scrollTo({ top: 0 });
  };
  const mine = LEVELS[MINE];
  const next = LEVELS[MINE + 1];
  const progress = Math.round(((SPEND - mine.from) / (next.from - mine.from)) * 100);
  const flame = streakBonusPercent(state.streak);
  const percent = mine.percent + flame;
  const coming = nextStep(state.bake);
  const need = state.bake && coming ? toBuy(state.bake) : 0;

  return (
    <div className="nx-app">
      {splash && (
        <div className="nx-splash" aria-hidden="true" onClick={endSplash} onAnimationEnd={(e) => e.target === e.currentTarget && endSplash()}>
          <ScoreName />
        </div>
      )}

      {tab === "home" && (
        <div className="nx-screen" key="home">
          <header className="nx-top">
            <div className="nx-brand">
              <img src="/site/app/demo/logo-red.webp" alt="Ar Amir" />
              <div>
                <b>{hello}, Амир</b>
                <small>Кондитерская и пекарня</small>
              </div>
            </div>
            <button type="button" className="nx-icon-btn" aria-label="Уведомления" onClick={() => openBell()}>
              <Bell size={19} strokeWidth={1.8} />
              {unread && <i className="nx-badge" />}
            </button>
          </header>

          <Showcase onOpen={setOpen} />
          <PlayCard state={state} />

          <section className="nx-sec">
            <div className="nx-sec__head">
              <h2 className="nx-h2">Витрина</h2>
              <button type="button" className="nx-link" onClick={() => (setSection("all"), go("menu"))}>
                Смотреть всё <ChevronRight size={15} strokeWidth={2.2} />
              </button>
            </div>
            <div className="nx-cats">
              {SECTIONS.map((c) => (
                <button type="button" className="nx-cat" key={c.key} onClick={() => (setSection(c.key), go("menu"))}>
                  <img src={photo(c.img, "-s")} alt="" loading="lazy" width={240} height={240} />
                  <b>{c.label}</b>
                </button>
              ))}
            </div>
          </section>

          <section className="nx-sec nx-pad">
            <button type="button" className="nx-strip" onClick={() => go("card")}>
              <span className="nx-medal" style={{ background: mine.medal, color: mine.ink }}>
                {mine.percent}%
              </span>
              <span className="nx-strip__mid">
                <b>{mine.name}</b>
                <small>
                  До уровня «{next.name}» — {money(next.from - SPEND)}
                </small>
                <span className="nx-bar">
                  <i style={{ width: `${progress}%` }} />
                </span>
              </span>
              <ChevronRight size={18} color="var(--nx-muted)" />
            </button>
          </section>
          <p className="nx-note">Демо: баланс и покупки — пример</p>
        </div>
      )}

      {tab === "menu" && <Menu section={section} onSection={setSection} onOpen={setOpen} />}

      {tab === "card" && (
        <div className="nx-screen nx-pad" key="card">
          <h1 className="nx-h nx-title">Бонусная карта</h1>
          <LevelCard level={level} onTap={() => setQr(true)} />
          <div className="nx-lvls" role="group" aria-label="Уровни">
            {LEVELS.map((l, i) => (
              <button type="button" key={l.key} className={i === level ? "is-on" : ""} aria-pressed={i === level} onClick={() => setLevel(i)}>
                {l.name}
                <small>{l.percent} %</small>
              </button>
            ))}
          </div>
          <div className="nx-next">
            {level === MINE ? (
              <>
                <b>
                  До уровня «{next.name}» — {money(next.from - SPEND)}
                </b>
                <div className="nx-bar">
                  <i style={{ width: `${progress}%` }} />
                </div>
              </>
            ) : (
              <b>{level < MINE ? "Пройден" : `Осталось ${money(LEVELS[level].from - SPEND)}`}</b>
            )}
            <small>{LEVELS[level].from ? `Покупки за 90 дней от ${money(LEVELS[level].from)}` : "С первой покупки"}</small>
          </div>
          <div className="nx-bal">
            <div>
              <small>На счёте</small>
              <b>{fmt(state.points)}</b>
            </div>
            <span className="nx-pill">
              <Wallet size={14} /> 1 балл = 1 ₸
            </span>
          </div>
          <div className="nx-list">
            <Row icon={<Percent size={17} />} title={`${percent} % баллами с покупки`} sub={flame ? `${mine.name} ${mine.percent} % + огонёк ${flame} %` : mine.name} />
            <Row icon={<ShoppingBag size={17} />} title="До 30 % чека баллами" />
            <Row icon={<Gift size={17} />} title="5 000 баллов" sub="Подарок ко дню рождения" />
          </div>
          <h2 className="nx-h2 nx-title--sub">История</h2>
          <div className="nx-list">
            {state.history.map((h, i) => (
              <Row
                key={i}
                icon={h.kind === "buy" ? <ShoppingBag size={17} /> : h.kind === "gift" ? <Gift size={17} /> : <Wallet size={17} />}
                title={h.title}
                sub={h.sub}
                end={`${h.points > 0 ? "+" : "−"}${fmt(Math.abs(h.points))}`}
                plus={h.points > 0}
              />
            ))}
          </div>
        </div>
      )}

      {tab === "me" && (
        <div className="nx-screen nx-pad" key="me">
          <div className="nx-me">
            <span className="nx-me__face">А</span>
            <div>
              <h1 className="nx-h">Амир</h1>
              <p>+7 707 123 45 67</p>
            </div>
          </div>
          <div className="nx-list">
            <Row icon={<Cake size={17} />} title="Дни рождения" end="2" onClick={() => setInfo("birthdays")} />
            <Row icon={<Bell size={17} />} title="Уведомления" onClick={() => openBell()} />
            <Row icon={<MessageCircle size={17} />} title="Чат с пекарней" onClick={() => setInfo("chat")} />
          </div>
          <div className="nx-list">
            <Row icon={<ScrollText size={17} />} title="Правила программы" onClick={() => setInfo("rules")} />
            <Row icon={<MapPin size={17} />} title="Где мы" onClick={() => setInfo("shops")} />
          </div>
        </div>
      )}

      <nav className="nx-tabs">
        <TabButton on={tab === "home"} label="Главная" Icon={Home} onClick={() => go("home")} />
        <TabButton on={tab === "menu"} label="Витрина" Icon={LayoutGrid} onClick={() => go("menu")} />
        <button type="button" className="nx-fab" onClick={() => setQr(true)} aria-label="Показать QR-код карты">
          <span className="nx-fab__qr">
            <QrCode size={27} strokeWidth={1.9} />
          </span>
          <b>{fmt(state.points)}</b>
        </button>
        <TabButton on={tab === "card"} label="Карта" Icon={CreditCard} onClick={() => go("card")} />
        <TabButton on={tab === "me"} label="Профиль" Icon={User} onClick={() => go("me")} />
      </nav>

      {open && <ProductSheet product={open} percent={percent} bake={state.bake} onClose={() => setOpen(null)} />}

      {qr && (
        <Sheet label="Бонусная карта" onClose={() => setQr(false)}>
          <div className="nx-qr">
            <div className="nx-qr__mini">
              <span className="nx-medal" style={{ background: mine.medal, color: mine.ink }}>
                {mine.percent}%
              </span>
              <div>
                <h2 className="nx-h2">Покажите кассиру</h2>
                <small>
                  {mine.name} · {fmt(state.points)} {pointsWord(state.points)}
                </small>
              </div>
            </div>
            <div className="nx-qr__box">
              <QRCodeSVG value={CARD_DIGITS.replace(/\s/g, "")} size={232} level="M" marginSize={0} fgColor="#2a1c13" />
              <code>{CARD_DIGITS}</code>
              <span className="nx-qr__tick" aria-hidden="true">
                <i />
              </span>
            </div>
            <div className="nx-qr__facts">
              <span>
                <b>+{percent} %</b>баллами с чека
              </span>
              <span>
                <b>до 30 %</b>оплата баллами
              </span>
              {coming && (
                <span>
                  <b>{money(need)}</b>и {coming.came.toLowerCase()}
                </span>
              )}
            </div>
          </div>
        </Sheet>
      )}

      {info === "bell" && (
        <Sheet label="Уведомления" title="Уведомления" onClose={() => setInfo(null)}>
          <div className="nx-list">
            <Row icon={<BellRing size={17} />} title="Огонёк ждёт до воскресенья" sub={`${state.streak} ${weeksWord(state.streak)} подряд`} />
            <Row icon={<CookingPot size={17} />} title="Кубок недели" sub="Итоги в воскресенье вечером" />
            <Row icon={<Wallet size={17} />} title="Начислено 52 балла" sub="Покупка на 1 300 ₸" />
            <Row icon={<Gift size={17} />} title="5 000 баллов ко дню рождения" sub="29 ноября" />
          </div>
        </Sheet>
      )}
      {info === "birthdays" && (
        <Sheet label="Дни рождения" title="Дни рождения" onClose={() => setInfo(null)}>
          <div className="nx-list">
            <Row icon={<Cake size={17} />} title="Амир" sub="6 декабря" />
            <Row icon={<Cake size={17} />} title="Мама" sub="14 марта" />
          </div>
          <p className="nx-sheet__p">За неделю до праздника — 5 000 баллов в подарок.</p>
        </Sheet>
      )}
      {info === "chat" && <Chat onClose={() => setInfo(null)} />}
      {info === "rules" && (
        <Sheet label="Правила программы" title="Правила" onClose={() => setInfo(null)}>
          <div className="nx-list">
            {LEVELS.map((l) => (
              <Row key={l.key} icon={<span className="nx-dot" style={{ background: l.medal }} />} title={l.name} sub={l.from ? `от ${money(l.from)} за 90 дней` : "с первой покупки"} end={`${l.percent} %`} />
            ))}
          </div>
          <div className="nx-list">
            {GAME_STREAK_BONUS.map((x) => (
              <Row key={x.weeks} icon={<Sparkles size={17} />} title={`Огонёк: ${x.weeks} ${weeksWord(x.weeks)} подряд`} end={`+${x.percent} %`} plus />
            ))}
          </div>
          <div className="nx-list">
            <Row icon={<CookingPot size={17} />} title="Печёшь в игре — забираешь в пекарне" sub="Продукты приезжают с каждой покупкой" />
          </div>
        </Sheet>
      )}
      {info === "shops" && (
        <Sheet label="Где мы" title="Где мы" onClose={() => setInfo(null)}>
          <div className="nx-list">
            <Row icon={<MapPin size={17} />} title="Пекарня и магазин" sub="Актобе, мкр. Алтын Орда, 4д · пр. Тәуелсіздік, 11" />
          </div>
        </Sheet>
      )}
    </div>
  );
}

function TabButton({ on, label, Icon, onClick }: { on: boolean; label: string; Icon: typeof Home; onClick: () => void }) {
  return (
    <button type="button" className={`nx-tab${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined} onClick={onClick}>
      <Icon size={22} strokeWidth={on ? 2.1 : 1.7} />
      {label}
    </button>
  );
}

function Row({ icon, title, sub, end, plus, onClick }: { icon: React.ReactNode; title: string; sub?: string; end?: string; plus?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <span className="nx-row__ic">{icon}</span>
      <span className="nx-row__mid">
        {title}
        {sub && <small>{sub}</small>}
      </span>
      {end && <span className={`nx-row__end${plus ? " is-plus" : ""}`}>{end}</span>}
      {onClick && <ChevronRight size={17} color="var(--nx-muted)" />}
    </>
  );
  return onClick ? (
    <button type="button" className="nx-row" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="nx-row">{body}</div>
  );
}

/* ── the showcase: one product per frame, shown whole ─────────────────── */
function Showcase({ onOpen }: { onOpen: (p: Product) => void }) {
  const items = SHOWCASE.map((id) => PRODUCTS.find((p) => p.id === id)!);
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const restUntil = useRef(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      const el = box.current;
      if (!el || Date.now() < restUntil.current || document.visibilityState !== "visible") return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % items.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 4600);
    return () => window.clearInterval(id);
  }, [items.length]);
  const rest = () => (restUntil.current = Date.now() + 8000);
  return (
    <div>
      <div className="nx-show" ref={box} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} onPointerDown={rest} onTouchMove={rest}>
        {items.map((p, i) => (
          <div className="nx-slide" key={p.id}>
            <button type="button" className="nx-hero" onClick={() => onOpen(p)}>
              <img src={photo(p.id, "-hero")} alt="" width={1080} height={1010} loading={i < 2 ? "eager" : "lazy"} />
              <span className="nx-hero__body">
                <b className="nx-h">{p.name}</b>
                <span className="nx-price">{money(p.price)}</span>
              </span>
            </button>
          </div>
        ))}
      </div>
      <div className="nx-dots" aria-hidden="true">
        {items.map((p, i) => (
          <i key={p.id} className={i === at ? "is-on" : ""} />
        ))}
      </div>
    </div>
  );
}

/* ── the catalogue ────────────────────────────────────────────────────── */
const plain = (s: string) => s.toLowerCase().replace(/ё/g, "е");
function Menu({ section, onSection, onOpen }: { section: Section | "all"; onSection: (s: Section | "all") => void; onOpen: (p: Product) => void }) {
  const [q, setQ] = useState("");
  const words = plain(q).split(/\s+/).filter(Boolean);
  const list = useMemo(
    () => PRODUCTS.filter((p) => (words.length ? words.every((w) => plain(p.name).includes(w)) : section === "all" || p.section === section)),
    [section, q], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = chips.current;
    const on = row?.querySelector<HTMLElement>(".is-on");
    if (row && on) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2 });
  }, [section]);
  return (
    <div className="nx-screen" key="menu">
      <div className="nx-pad">
        <h1 className="nx-h nx-title">Витрина</h1>
        <label className="nx-search">
          <Search size={18} strokeWidth={1.9} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти" inputMode="search" enterKeyHint="search" aria-label="Найти товар" />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Очистить">
              <X size={16} />
            </button>
          )}
        </label>
      </div>
      <div className="nx-chips" ref={chips}>
        {[{ key: "all" as const, label: "Всё" }, ...SECTIONS].map((c) => (
          <button type="button" key={c.key} className={`nx-chip${!words.length && section === c.key ? " is-on" : ""}`} onClick={() => (setQ(""), onSection(c.key))}>
            {c.label}
          </button>
        ))}
      </div>
      {list.length ? (
        <div className="nx-grid">
          {list.map((p) => (
            <button type="button" className="nx-card" key={p.id} onClick={() => onOpen(p)}>
              <span className="nx-card__ph">
                <img src={photo(p.id)} alt="" loading="lazy" width={720} height={720} />
                {p.hit && <span className="nx-hit">хит</span>}
              </span>
              <b>{p.name}</b>
              <span className="nx-price">{money(p.price)}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="nx-empty">Ничего не нашли</p>
      )}
    </div>
  );
}

function ProductSheet({ product, percent, bake, onClose }: { product: Product; percent: number; bake: Bake | null; onClose: () => void }) {
  const [size, setSize] = useState(0);
  // the other sizes' pictures are fetched at once, so «Половина» changes the picture without a wait
  useEffect(() => product.sizes?.forEach((s) => s.photo && (new Image().src = photo(s.photo))), [product]);
  const price = product.sizes ? product.sizes[size].price : product.price;
  const gain = Math.round((price * percent) / 100);
  const came = bake ? deliver(bake, price).steps : [];
  return (
    <Sheet label={product.name} onClose={onClose} flush>
      <div className="nx-pd__ph">
        <img src={photo(product.sizes?.[size].photo ?? product.id)} alt="" width={720} height={720} />
      </div>
      <div className="nx-pd">
        <h2 className="nx-h">{product.name}</h2>
        {product.sizes && (
          <div className="nx-sizes" role="group" aria-label="Размер">
            {product.sizes.map((s, i) => (
              <button type="button" key={s.label} className={i === size ? "is-on" : ""} aria-pressed={i === size} onClick={() => setSize(i)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
        <div className="nx-pd__row">
          <span className="nx-price">{money(price)}</span>
          <span className="nx-gains">
            <span className="nx-pill">+{fmt(gain)} {pointsWord(gain)}</span>
            {came.length > 0 && <span className="nx-pill nx-pill--mix">{came.slice(0, 3).map((x, i) => <img key={i} src={ingredient(x.icon)} alt={x.name} />)}{came.length === 1 && came[0].name}</span>}
          </span>
        </div>
        <p>{product.text}</p>
      </div>
    </Sheet>
  );
}

function Chat({ onClose }: { onClose: () => void }) {
  const [lines, setLines] = useState([{ me: false, text: "Здравствуйте! Чем помочь?" }]);
  const [text, setText] = useState("");
  const send = () => {
    const t = text.trim();
    if (!t) return;
    setLines((l) => [...l, { me: true, text: t }]);
    setText("");
  };
  return (
    <Sheet label="Чат с пекарней" title="Чат с пекарней" onClose={onClose}>
      <div className="nx-chat">
        {lines.map((l, i) => (
          <p key={i} className={l.me ? "is-me" : ""}>
            {l.text}
          </p>
        ))}
      </div>
      <form className="nx-say" onSubmit={(e) => (e.preventDefault(), send())}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Сообщение" aria-label="Сообщение" enterKeyHint="send" />
        <button type="submit" aria-label="Отправить" disabled={!text.trim()}>
          <Send size={18} />
        </button>
      </form>
    </Sheet>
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

/* The game, right under the showcase: the dessert this customer is baking, in the player's own bakery. A tap makes the
   card itself grow into the game's screen — the room and the stand travel to exactly where the game draws them. */
const EMBERS = [[8, 0, 5.2], [22, 1.8, 6.1], [37, 3.1, 4.8], [55, 0.9, 5.6], [70, 2.4, 6.4], [88, 4.0, 5.0]];
const ROOM = [1000, 1506] as const, EASE = "cubic-bezier(0.3, 0.75, 0.2, 1)", OPEN_MS = 520;
/** Where object-fit: cover puts the room inside a box, `ox` / `oy` = object-position. */
const cover = (x: number, y: number, w: number, h: number, ox: number, oy: number) => {
  const k = Math.max(w / ROOM[0], h / ROOM[1]);
  return { k, x: x + (w - ROOM[0] * k) * ox, y: y + (h - ROOM[1] * k) * oy };
};
const StarPic = () => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6 6.600.900-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.900z" fill="#ffc928" stroke="#e08a00" strokeWidth="1.500" strokeLinejoin="round" /></svg>;
function PlayCard({ state }: { state: DemoState }) {
  const router = useRouter();
  const [built, setBuilt] = useState<number | null>(null);
  const [stars, setStars] = useState(0);
  const [opening, setOpening] = useState<{ card: DOMRect; stand: DOMRect } | null>(null);
  const card = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const p = readProgress();
    setBuilt(builtOf(p));
    setStars(Math.min(STARS_GIFT, inHand(p)));
    router.prefetch("/app/igra");
  }, [router]);
  const step = readyStep(state.bake), coming = nextStep(state.bake), r = state.bake ? recipeOf(state.bake.id) : null;
  const enter = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || !card.current) return;
    e.preventDefault();
    if (opening) return;
    setOpening({ card: card.current.getBoundingClientRect(), stand: card.current.querySelector(".bk")!.getBoundingClientRect() });
    window.setTimeout(() => router.push("/app/igra"), OPEN_MS);
  };
  /** Runs once, when the full-screen copy is in the page: everything starts from where the card had it. */
  const fly = useCallback((el: HTMLSpanElement | null) => {
    if (!el || !opening) return;
    const box = el.getBoundingClientRect(), c = opening.card, img = el.querySelector("img")!, st = el.querySelector<HTMLElement>(".nx-open__stand")!;
    const how: KeyframeAnimationOptions = { duration: OPEN_MS, easing: EASE, fill: "both" };
    const from = cover(c.left - box.left, c.top - box.top, c.width, c.height, 0.5, 0.24), to = cover(0, 0, box.width, box.height, 0.5, 0);
    img.style.width = `${ROOM[0] * to.k}px`;
    img.style.left = `${to.x}px`;
    img.style.top = `${to.y}px`;
    img.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.k / to.k})` }, { transform: "none" }], how);
    el.animate([{ clipPath: `inset(${c.top - box.top}px ${box.right - c.right}px ${box.bottom - c.bottom}px ${c.left - box.left}px round 28px)` }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], how);
    const s = st.getBoundingClientRect(), o = opening.stand;
    st.animate([{ transform: `translate(${o.left - s.left}px, ${o.top - s.top}px) scale(${o.width / s.width})` }, { transform: "none" }], how);
  }, [opening]);
  return (
    <section className="nx-sec nx-sec--play">
      <IconDefs />
      <Link className="nx-play" href="/app/igra" onClick={enter} ref={card}>
        <span className="nx-play__world" aria-hidden="true">
          {built != null && <img src={room(built)} alt="" />}
          {EMBERS.map(([x, d, t], i) => (
            <i key={i} className="nx-ember" style={{ left: `${x}%`, animationDelay: `${d}s`, animationDuration: `${t}s` }} />
          ))}
        </span>
        <Stand bake={state.bake} className="nx-play__stand" />
        <span className="nx-play__text">
          <span className="nx-play__facts"><i><Fire size={21} /> {state.streak}</i>{built != null && <i><StarPic /> {stars} из {STARS_GIFT}</i>}</span>
          <b>{r ? r.mine : "Что испечём?"}</b>
          <small>{step ? step.came : r && coming ? `Купи ещё на ${money(toBuy(state.bake!))}` : "Испеки — и забери в пекарне"}</small>
          <span className="nx-play__go">{!r ? "Выбрать" : "Играть"}</span>
        </span>
      </Link>
      {opening && built != null && createPortal(
        <span className="nx-open" aria-hidden="true" ref={fly}>
          <img src={room(built)} alt="" />
          <span className="nx-open__stand"><Stand bake={state.bake} /></span>
        </span>,
        document.querySelector(".nx")!,
      )}
    </section>
  );
}
