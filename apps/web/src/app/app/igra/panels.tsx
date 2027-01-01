"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { streakBonusPercent } from "@bakery-os/shared";
import { bakeryLevel, daysWord, demoWeeks, fmt, hotLeft, ingredient, levelOf, playLimit, RECIPES, SMALL_GIFTS, STARS_GIFT, weeksWord, type DemoCoupon, type DemoState, type Recipe } from "@/components/game/demo-state";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { Coin, Fire, GiftBox } from "./icons";
import { Pic } from "./m3/level";
import { Stand } from "./stand";

// What opens over the bakery: one quiet sheet for all of them, the goods on real photographs.

export const photo = (id: string, size: "" | "-s" = "-s") => `/site/app/photo/${id}${size}.webp`;
export function Photo({ id, big = false }: { id: string; big?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photo(id, big ? "" : "-s")} alt="" draggable={false} decoding="async" />;
}
const Lock = () => <svg className="hx-lock" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fff" strokeWidth="3" /><rect x="4" y="10.500" width="16" height="11" rx="3.500" fill="#fff" /></svg>;

export function Panel({ title, mark, onClose, children }: { title: string; mark?: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  useBack(onClose);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="hx-veil" onClick={onClose}>
      <div className="hx-panel" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 className="hx-title">{title}{mark}</h2>
        <button className="hx-x" onClick={onClose} aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg></button>
        <div className="hx-body">{children}</div>
      </div>
    </div>
  );
}

/** The recipe book: what was bought once can be baked. */
export function Recipes({ state, fx, onPick }: { state: DemoState; fx: Fx; onPick: (id: string) => void }) {
  const [look, setLook] = useState<Recipe | null>(null);
  if (look) {
    const open = state.open.includes(look.id), now = state.bake?.id === look.id;
    return (
      <div className="hx-recipe">
        <div className={open ? "" : "off"}><Photo id={look.photo} big /></div>
        <h3>{look.name}</h3>
        {open && <p className="hx-mix">{look.steps.map((s, i) => <span key={i}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={ingredient(s.icon)} alt="" />{s.name}</span>)}</p>}
        <p className="hx-line">{open ? <>Подарок за покупки на <b>{fmt(look.cost * look.steps.length)} ₸</b><br />С игрой — на <b>{fmt((look.cost - playLimit(look)) * look.steps.length)} ₸</b></> : look.room ? <>Рецепт откроется, когда пекарня дорастёт до уровня {SMALL_GIFTS.length + 1}</> : <>Рецепт откроется с первой покупкой · {fmt(look.price)} ₸</>}</p>
        {open && !state.bake && <button className="gd-btn" onClick={() => { fx.pop(); onPick(look.id); }}>Печь</button>}
        <button className="gd-link" onClick={() => { fx.tap(); setLook(null); }}>{now ? "Сейчас печётся · к рецептам" : "К рецептам"}</button>
      </div>
    );
  }
  return (
    <div className="hx-cards">
      {RECIPES.map((r) => {
        const open = state.open.includes(r.id), n = state.baked[r.id] ?? 0, now = state.bake?.id === r.id;
        return (
          <button key={r.id} className={`hx-card${open ? "" : " off"}${state.fresh === r.id ? " fresh" : ""}`} onClick={() => { fx.tap(); setLook(r); }}>
            <span><Photo id={r.photo} />{!open && <Lock />}{now && <em>печётся</em>}{n > 0 && <em className="n">×{n}</em>}</span>{r.name}
          </button>
        );
      })}
    </div>
  );
}

/** What a small gift can be: the bakery's level opens it, the check decides. `fresh` = the level just reached. */
function Ladder({ level, fresh = false, all = false, children }: { level: number; fresh?: boolean; /** The closed ones too. */ all?: boolean; children?: React.ReactNode }) {
  return (
    <div className="hx-ladder">
      {SMALL_GIFTS.filter((x) => all || x.level <= level).map((x) => (
        <div key={x.level} className={`${x.level > level ? "off" : ""}${fresh && x.level === level ? " fresh" : ""}`}>
          <span><Photo id={x.photo} />{x.level > level && <Lock />}</span>
          <b>{x.name}</b>
          <em>{x.level > level ? `уровень ${x.level}` : <>чек от<br />{fmt(x.min)} ₸</>}</em>
        </div>
      ))}
      {children}
    </div>
  );
}
/** The bakery's level: what it gives now and what it will give. */
export function Growth({ gifts, hand, recipe }: { gifts: number; hand: number; recipe: Recipe }) {
  const level = levelOf(gifts), next = SMALL_GIFTS[level]?.from ?? recipe.room!, from = SMALL_GIFTS[level - 1].from, done = gifts >= recipe.room!;
  return (
    <>
      {!done && (
        <div className="hx-grow-bar">
          <b>До уровня {level + 1}</b>
          <span>{Array.from({ length: next - from }, (_, i) => <i key={i} className={from + i < gifts ? "on" : ""}><GiftBox size={30} /></i>)}</span>
        </div>
      )}
      <Ladder level={level} all>
        <div className={done ? "" : "off"}><span><Photo id={recipe.photo} />{!done && <Lock />}</span><b>{recipe.name}</b><em>{done ? "рецепт открыт" : `уровень ${SMALL_GIFTS.length + 1}`}</em></div>
      </Ladder>
      <p className="hx-rule"><b>{STARS_GIFT}</b><Pic name="star" size={28} /><b>=</b><GiftBox size={28} /><span>ещё {Math.max(0, STARS_GIFT - hand)}</span></p>
    </>
  );
}
/** Ten stars: a gift to the next purchase. A new level of the bakery is told on the same screen. */
export function Prize({ gifts, fx, onDone }: { gifts: number; fx: Fx; onDone: () => void }) {
  useBack(onDone);
  const level = levelOf(gifts), up = levelOf(gifts - 1) < level, recipe = RECIPES.find((x) => x.room === gifts);
  useEffect(() => { fx.big(); }, [fx]);
  return (
    <div className="hx-prize">
      <div className="gd-rays" />
      <div className="hx-prize-body">
        <span className="box"><GiftBox size={116} /></span>
        <h2>{up || recipe ? "Пекарня выросла!" : "Подарок твой!"}</h2>
        <p>{up || recipe ? `Уровень ${bakeryLevel(gifts)} и подарок к покупке` : "К следующей покупке"}</p>
        <div className="card">
          <Ladder level={level} fresh={up}>{recipe && <div className="fresh"><span><Photo id={recipe.photo} /></span><b>{recipe.name}</b><em>новый рецепт</em></div>}</Ladder>
        </div>
      </div>
      <button className="gd-btn" onClick={onDone}>Забрать</button>
    </div>
  );
}

const QR = ({ value }: { value: string }) => <span className="qr"><QRCodeSVG value={value} size={164} level="M" fgColor="#3c2a1e" /></span>;
/** What waits in the bakery: the small gifts lie in one pile, each baked dessert by itself. */
export function Gifts({ state, level, fx }: { state: DemoState; level: number; fx: Fx }) {
  const small = state.coupons.filter((c) => c.small), big = state.coupons.filter((c) => !c.small);
  const only = big.length + (small.length ? 1 : 0) === 1;
  const [coupon, setCoupon] = useState<DemoCoupon | null>(only ? state.coupons[0] : null);
  const all = !only && <button className="gd-link" onClick={() => { fx.tap(); setCoupon(null); }}>Все подарки</button>;
  if (coupon?.small) return (
    <div className="hx-ticket">
      <QR value="2200071070412" />
      <Ladder level={level} />
      <p className="hx-line">Один подарок на чек · 7 дней</p>
      {all}
    </div>
  );
  if (coupon) return (
    <div className="hx-ticket">
      <div><Photo id={coupon.photo} big /></div>
      <b>{coupon.title}</b>
      <QR value={`22000${coupon.id.length}70412`} />
      <p className="hx-line">{coupon.given ? "Отправлен в подарок" : "Покажи на кассе"} · 14 дней</p>
      {all}
    </div>
  );
  return (
    <>
      {small.length > 0 && <button className="hx-coupon" onClick={() => { fx.tap(); setCoupon(small[0]); }}><span className="box"><GiftBox size={52} /></span><span><b>Подарок к покупке</b>{small.length > 1 ? `Их у тебя ${small.length}` : "Ждёт в пекарне"}</span><em>QR</em></button>}
      {big.map((c) => <button className="hx-coupon" key={c.id} onClick={() => { fx.tap(); setCoupon(c); }}><Photo id={c.photo} /><span><b>{c.title}</b>{c.given ? "Отправлен в подарок" : "Ждёт в пекарне"}</span><em>QR</em></button>)}
    </>
  );
}

export function Flame({ state, left }: { state: DemoState; left: number }) {
  const now = streakBonusPercent(state.streak);
  return (
    <div className="hx-center">
      <div className="hx-hero"><Fire size={104} /><b>{state.streak}</b></div>
      <p className="hx-big">{weeksWord(state.streak)} подряд</p>
      {now > 0 && <span className="hx-pill"><Coin size={22} /> +{now} % баллов</span>}
      {hotLeft(state) > 0 && <span className="hx-pill hot"><b>×2</b> Печь горячая ещё {Math.ceil(hotLeft(state) / 36e5)} ч</span>}
      <div className="hx-weeks">{demoWeeks(state.streak).map((w) => <i key={w.n} className={w.lit ? "on" : w.next ? "next" : ""}>{w.lit ? <Fire size={26} /> : w.label}</i>)}</div>
      {!state.weekDone && <p className="hx-line">Загляни в пекарню, осталось <b>{left} {daysWord(left)}</b></p>}
    </div>
  );
}

/** Told once, in three pictures. */
export function Intro({ onDone }: { onDone: () => void }) {
  const r = RECIPES[0];
  return (
    <div className="hx-intro">
      <div className="hx-intro-in">
        <h2>Играй —<br />и забирай подарки</h2>
        <ol>
          <li><span className="stars"><Pic name="star" size={34} /><Pic name="star" size={46} /><Pic name="star" size={34} /></span><b>Побеждаешь — копишь звёзды</b></li>
          <li><span><GiftBox size={66} /></span><b>{STARS_GIFT} звёзд — подарок к покупке</b></li>
          <li><span><Stand bake={{ id: r.id, done: 3, have: 0, money: 0 }} /></span><b>Покупаешь — печётся большой десерт</b></li>
        </ol>
        <button className="gd-btn" onClick={onDone}>Начать</button>
      </div>
    </div>
  );
}
