"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { streakBonusPercent } from "@bakery-os/shared";
import { daysWord, demoWeeks, fmt, hotLeft, ingredient, playLimit, RECIPES, stepsWord, weeksWord, type DemoCoupon, type DemoState, type Recipe } from "@/components/game/demo-state";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { Coin, Fire } from "./icons";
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
        <p className="hx-line">{open ? <>Подарок за покупки на <b>{fmt(look.cost * look.steps.length)} ₸</b><br />С игрой — на <b>{fmt((look.cost - playLimit(look)) * look.steps.length)} ₸</b></> : look.room ? <>Рецепт откроется, когда терраса будет готова</> : <>Рецепт откроется с первой покупкой · {fmt(look.price)} ₸</>}</p>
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

export function Gifts({ state, fx }: { state: DemoState; fx: Fx }) {
  const [coupon, setCoupon] = useState<DemoCoupon | null>(state.coupons.length === 1 ? state.coupons[0] : null);
  if (coupon) return (
    <div className="hx-ticket">
      <div><Photo id={coupon.photo} big /></div>
      <b>{coupon.title}</b>
      <span className="qr"><QRCodeSVG value={`22000${coupon.id.length}70412`} size={164} level="M" fgColor="#3c2a1e" /></span>
      <p className="hx-line">{coupon.given ? "Отправлен в подарок" : "Покажи на кассе"} · 14 дней</p>
      {state.coupons.length > 1 && <button className="gd-link" onClick={() => { fx.tap(); setCoupon(null); }}>Все подарки</button>}
    </div>
  );
  return <>{state.coupons.map((c) => <button className="hx-coupon" key={c.id} onClick={() => { fx.tap(); setCoupon(c); }}><Photo id={c.photo} /><span><b>{c.title}</b>{c.given ? "Отправлен в подарок" : "Ждёт в пекарне"}</span><em>QR</em></button>)}</>;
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
        <h2>Испеки —<br />и забери настоящую</h2>
        <ol>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <li><span>{["flour", "curd", "cherry"].map((x) => <img key={x} src={ingredient(x)} alt="" />)}</span><b>Покупаешь — приезжают продукты</b></li>
          <li><span><Stand bake={{ id: r.id, done: 3, have: 0, money: 0 }} /></span><b>Играешь — подарок ближе</b></li>
          <li><span className="ph"><Photo id={r.photo} /></span><b>Готово — забираешь в пекарне</b></li>
        </ol>
        <button className="gd-btn" onClick={onDone}>Начать</button>
      </div>
    </div>
  );
}
export const leftSteps = (state: DemoState) => {
  if (!state.bake) return "";
  const n = RECIPES.find((r) => r.id === state.bake!.id)!.steps.length - state.bake.done;
  return `ещё ${n} ${stepsWord(n)}`;
};
