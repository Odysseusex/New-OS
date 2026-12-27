"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";
import {
  CUP_REWARDS, cupPrize, cupStanding, daysWord, DEMO_SETS, DEMO_TOTAL_CARDS, demoWeeks, ENERGY_MAX, ENERGY_STEP, fmt, weeksWord,
  type DemoCard, type DemoCoupon, type DemoState,
} from "@/components/game/demo-state";
import type { Fx } from "./fx";
import { Album as AlbumIcon, Bolt, Coin, Fire, GiftBox, Trophy } from "./icons";

// What opens over the bakery: one frame for all of them, the goods on real photographs.

export const photo = (id: string, size: "" | "-s" = "-s") => `/site/app/photo/${id}${size}.webp`;
export function Photo({ id, big = false }: { id: string; big?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={photo(id, big ? "" : "-s")} alt="" draggable={false} decoding="async" />;
}
const Lock = () => <svg className="hx-lock" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fff" strokeWidth="3" /><rect x="4" y="10.500" width="16" height="11" rx="3.500" fill="#fff" /></svg>;

export function Panel({ title, tall = false, onClose, children }: { title: string; tall?: boolean; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="hx-veil" onClick={onClose}>
      <div className={`hx-panel${tall ? " tall" : ""}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 className="hx-title">{title}</h2>
        <button className="hx-x" onClick={onClose} aria-label="Закрыть"><svg width="18" height="18" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" /></svg></button>
        <div className="hx-body">{children}</div>
      </div>
    </div>
  );
}

export function Album({ state, left, fx }: { state: DemoState; left: number; fx: Fx }) {
  const [look, setLook] = useState<DemoCard | null>(null);
  return (
    <>
      <p className="hx-line">Открыто <b>{state.open.length}</b> из {DEMO_TOTAL_CARDS} · ещё {left} {daysWord(left)}</p>
      {DEMO_SETS.map((s) => {
        const have = s.cards.filter((c) => state.open.includes(c.id)).length;
        const done = have === s.cards.length;
        return (
          <section className={`hx-set${done ? " done" : ""}`} key={s.id}>
            <header>
              <div>
                <h3>{s.name}</h3>
                <span className="hx-dots">{s.cards.map((c, i) => <i key={c.id} className={i < have ? "on" : ""} />)}</span>
              </div>
              <div className="hx-setgift"><Photo id={s.giftPicture} /><span>{done ? "Подарок твой" : "Подарок"}<b>{s.gift}</b></span></div>
            </header>
            <div className="hx-cards">
              {s.cards.map((c) => {
                const open = state.open.includes(c.id);
                return (
                  <button key={c.id} className={`hx-card${open ? "" : " off"}${state.fresh === c.id ? " fresh" : ""}`} onClick={() => { fx.tap(); setLook(c); }}>
                    <span><Photo id={c.picture} />{!open && <Lock />}</span>{c.name}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
      {look && (
        <div className="hx-look" onClick={() => setLook(null)}>
          <div><Photo id={look.picture} big /><b>{look.name}</b><span>{fmt(look.price)} ₸{state.open.includes(look.id) ? " · открыта" : ""}</span></div>
        </div>
      )}
    </>
  );
}

export function Gifts({ state, fx, onAlbum }: { state: DemoState; fx: Fx; onAlbum: () => void }) {
  const [coupon, setCoupon] = useState<DemoCoupon | null>(null);
  if (coupon) return (
    <div className="hx-ticket">
      <Photo id={coupon.picture} big />
      <b>{coupon.title}</b>
      <div><QRCodeSVG value={`22000${coupon.id.length}70412`} size={168} level="M" fgColor="#3c2a1e" /></div>
      <span>Покажи кассиру · 14 дней</span>
      <button className="gd-btn" onClick={() => { fx.tap(); setCoupon(null); }}>Готово</button>
    </div>
  );
  const next = DEMO_SETS.map((s) => ({ s, left: s.cards.filter((c) => !state.open.includes(c.id)) })).filter((x) => x.left.length > 0).sort((a, b) => a.left.length - b.left.length)[0];
  return (
    <>
      {state.coupons.map((c) => (
        <button className="hx-coupon" key={c.id} onClick={() => { fx.tap(); setCoupon(c); }}><Photo id={c.picture} /><span><b>{c.title}</b>{c.why}</span><em>Показать</em></button>
      ))}
      {next && (
        <button className="hx-coupon wait" onClick={onAlbum}>
          <Photo id={next.s.giftPicture} />
          <span><b>{next.s.gift}</b>{next.left.length === 1 ? `Осталась карточка: ${next.left[0].name}` : `Осталось карточек: ${next.left.length}`}</span>
          <svg width="20" height="20" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="#b58a5c" strokeWidth="3.400" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
    </>
  );
}

export function Flame({ state, left, onHelp }: { state: DemoState; left: number; onHelp: () => void }) {
  const now = streakBonusPercent(state.streak);
  return (
    <div className="hx-center">
      <div className="hx-hero"><Fire size={112} /><b>{state.streak}</b></div>
      <p className="hx-big">{weeksWord(state.streak)} подряд</p>
      {now > 0 && <span className="hx-pill"><Coin size={22} /> +{now} % баллов</span>}
      <div className="hx-weeks">{demoWeeks(state.streak).map((w) => <i key={w.n} className={w.lit ? "on" : w.next ? "next" : ""}>{w.lit ? <Fire size={26} /> : w.label}</i>)}</div>
      <p className="hx-line">{state.weekDone ? "Эта неделя засчитана" : <>Нужна покупка, осталось <b>{left} {daysWord(left)}</b></>}</p>
      <button className="gd-link" onClick={onHelp}>Как это работает</button>
    </div>
  );
}

export function Energy({ state, onCup, onBuy }: { state: DemoState; onCup: () => void; onBuy: () => void }) {
  const full = state.energy >= ENERGY_MAX;
  return (
    <div className="hx-center">
      <div className="hx-hero blue"><Bolt size={112} /><b>{state.energy}</b></div>
      <div className="hx-fill"><i style={{ width: `${full ? 100 : (state.rest / ENERGY_STEP) * 100}%` }} /><span>{full ? "Полный запас" : `${fmt(state.rest)} / ${fmt(ENERGY_STEP)} ₸`}</span></div>
      <p className="hx-big sm">{full ? "Пора играть" : `Ещё ${fmt(ENERGY_STEP - state.rest)} ₸ — и новая`}</p>
      <div className="hx-chain"><span><GiftBox size={34} />Покупка<br />1 000 ₸</span><i>→</i><span><Bolt size={34} />1 энергия</span><i>→</i><span><Trophy size={34} />Игра<br />за призы</span></div>
      {state.energy > 0
        ? <button className="gd-btn gold" onClick={onCup}>К призам</button>
        : <button className="gd-btn" onClick={onBuy}>Демо: сделать покупку</button>}
    </div>
  );
}

export function CupPanel({ state, left, onPlay, onEnergy }: { state: DemoState; left: number; onPlay: () => void; onEnergy: () => void }) {
  const { rows, place, prize, need } = cupStanding(state.cup.best);
  // the first places and the customer's surroundings: nobody reads a table to its end
  const shown = rows.filter((r) => r.place <= 5 || (place && Math.abs(r.place - place) <= 1) || r.place === 10);
  return (
    <>
      <div className="hx-podium">
        <div><Photo id="frambini" /><em>2–3</em><b>Кусок<br />Фрамбини</b></div>
        <div className="first"><Photo id="frambini" big /><em>1</em><b>Целый торт<br />Фрамбини</b></div>
        <div><span><Coin size={56} /></span><em>4–10</em><b>300<br />баллов</b></div>
      </div>
      <div className="hx-each">{CUP_REWARDS.map((r) => <span key={r.from}><b><Coin size={20} />+{r.points}</b>{r.from ? `от ${fmt(r.from)}` : "любой счёт"}</span>)}</div>
      <p className="hx-line hx-mine">{place ? <>Ты на <b>{place} месте</b>{need > 0 && place > 1 && <> · до {place <= 10 ? "следующего" : "призов"} {fmt(need)}</>}{prize && place === 1 && <> · {prize.name}</>}</> : <>Итоги через <b>{left} {daysWord(left)}</b></>}</p>
      <ol className="hx-table">
        {shown.map((r, i) => (
          <li key={r.name} className={`${r.me ? "me" : ""}${i > 0 && r.place - shown[i - 1].place > 1 ? " gap" : ""}`}>
            <i className={`p${r.place}`}>{r.place}</i><span>{r.name}</span>{cupPrize(r.place) && (cupPrize(r.place)!.picture ? <Photo id={cupPrize(r.place)!.picture!} /> : <Coin size={22} />)}<b>{fmt(r.score)}</b>
          </li>
        ))}
      </ol>
      <div className="hx-stick">
        {state.energy > 0
          ? <button className="gd-btn gold" onClick={onPlay}>Играть за <Bolt size={26} /> 1<small>есть {state.energy}</small></button>
          : <button className="gd-btn blue" onClick={onEnergy}>Нужна энергия <Bolt size={24} /></button>}
      </div>
    </>
  );
}

export function Help({ onClose }: { onClose: () => void }) {
  const rows: [React.ReactNode, string, string][] = [
    [<Coin size={42} key="c" />, "Баллы", "С каждой покупки по карте"],
    [<Fire size={42} key="f" />, "Огонёк", `Покупай каждую неделю — до\u00a0+${Math.max(...GAME_STREAK_BONUS.map((x) => x.percent))}\u00a0% к\u00a0баллам`],
    [<Bolt size={42} key="b" />, "Энергия", "1\u00a0за каждые 1\u00a0000\u00a0₸ покупок"],
    [<AlbumIcon size={42} key="a" />, "Коллекция", "Новый товар — карточка, полный набор — подарок"],
    [<Trophy size={42} key="t" />, "Кубок недели", "Игра за энергию, призы десяти лучшим"],
  ];
  return (
    <>
      {rows.map(([icon, name, text]) => <div className="hx-rule" key={name}>{icon}<div><b>{name}</b><span>{text}</span></div></div>)}
      <button className="gd-btn" onClick={onClose}>Понятно</button>
    </>
  );
}
