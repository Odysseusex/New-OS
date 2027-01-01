"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { streakBonusPercent } from "@bakery-os/shared";
import { daysWord, demoWeeks, goodArt, goodPhoto, hotLeft, weeksWord, type DemoCoupon, type DemoState, type Good } from "@/components/game/demo-state";
import { Badge, Bar, Ear } from "./bits";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { Coin, Fire, GiftBox } from "./icons";
import { Pic } from "./m3/level";
import { TASKS_ALL, tasksOf, titleAt, titleNo, type Progress } from "./m3/progress";

// What opens over the bakery: one quiet sheet for all of them, the goods on real photographs.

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

/** What growing gives: every title with what comes with it, those ahead seen from the start. */
export function Titles({ level, have, need }: { level: number; have: number; need: number }) {
  const now = titleNo(level);
  return (
    <>
      <div className="hx-grown flat"><Badge level={level + 1} size={58} /><div><b>До уровня {level + 1}</b><Bar from={have} need={need} /></div><em>{have}/{need}<Pic name="star" size={20} /></em></div>
      <div className="hx-titles">
        {Array.from({ length: now + 5 }, (_, i) => i).slice(Math.max(0, now - 1)).map((i) => {
          const t = titleAt(i);
          return <div key={i} className={i === now ? "on" : i > now ? "off" : ""}><Badge level={t.from} metal={i} size={68} /><div><b>{t.name}</b><span>{t.gives}</span></div>{i < now && <em>✓</em>}</div>;
        })}
      </div>
    </>
  );
}
/** Today's three tasks and what all of them together give. `onTake(-1)` takes the last. */
export function Tasks({ progress, onTake }: { progress: Progress; onTake: (i: number) => void }) {
  const list = tasksOf(progress), done = progress.day.taken.length;
  return (
    <div className="hx-tasks">
      {list.map((t, i) => {
        const taken = progress.day.taken.includes(i), ok = t.have >= t.need;
        return (
          <div key={i} className={taken ? "done" : ""}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {t.pic === "tower" || t.pic === "match" ? <img src={`/site/app/igra/m3/btn-${t.pic}.webp?v=1`} alt="" /> : <Pic name={t.pic} size={46} />}
            <div><b>{t.name}</b><Bar from={t.have} need={t.need} /></div>
            {taken ? <em>✓</em> : ok ? <button onClick={() => onTake(i)}>+{t.gives}<Pic name="star" size={22} /></button> : <em>{t.have}/{t.need}</em>}
          </div>
        );
      })}
      <div className={`all${progress.day.all ? " done" : ""}`}>
        <GiftBox size={46} />
        <div><b>Всё за день</b><span><Pic name="star" size={22} />{TASKS_ALL}<Pic name="pin" size={24} /><Pic name="rocketH" size={24} /><Pic name="bomb" size={24} /></span></div>
        {progress.day.all ? <em>✓</em> : done === 3 ? <button onClick={() => onTake(-1)}>Забрать</button> : <em>{done}/3</em>}
      </div>
    </div>
  );
}

const QR = ({ value }: { value: string }) => <span className="qr"><QRCodeSVG value={value} size={164} level="M" fgColor="#3c2a1e" /></span>;
/** A good as it is handed over: its photograph, or the drawing while there is none. */
export function GoodPic({ good, big = false }: { good: Good; big?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={good.drawn ? "drawn" : ""} src={goodPhoto(good, big ? "" : "-s") ?? goodArt(good.id)} alt="" draggable={false} decoding="async" />;
}
/** What waits in the bakery. */
export function Gifts({ state, days, fx }: { state: DemoState; days: number; fx: Fx }) {
  const [coupon, setCoupon] = useState<DemoCoupon | null>(state.coupons.length === 1 ? state.coupons[0] : null);
  if (!state.coupons.length) return <p className="hx-line">Пока пусто</p>;
  if (coupon) return (
    <div className="hx-ticket">
      <div><GoodPic good={coupon.good} big /></div>
      <b>{coupon.good.name}</b>
      <QR value={`22000${coupon.id.slice(-8)}`} />
      <p className="hx-line">{coupon.given ? "Отправлен в подарок" : "Покажи на кассе"} · {days} дней</p>
      {state.coupons.length > 1 && <button className="gd-link" onClick={() => { fx.tap(); setCoupon(null); }}>Все подарки</button>}
    </div>
  );
  return <>{state.coupons.map((c) => <button className="hx-coupon" key={c.id} onClick={() => { fx.tap(); setCoupon(c); }}><GoodPic good={c.good} /><span><b>{c.good.name}</b>{c.given ? "Отправлен в подарок" : "Ждёт в пекарне"}</span><em>QR</em></button>)}</>;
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
  return (
    <div className="hx-intro">
      <div className="hx-intro-in">
        <h2>Играй, расти —<br />и забирай подарки</h2>
        <ol>
          <li><span className="world" /><b>Побеждай — открывай пекарни по всему миру</b></li>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <li><span className="goods">{["vatrushka", "cr-nutella", "norwegian"].map((x) => <img key={x} src={goodArt(x)} alt="" />)}</span><b>Впереди подарки: от булочки до целого торта</b></li>
          <li><span className="ears"><Ear size={62} /></span><b>Играешь и покупаешь — подарок ближе</b></li>
        </ol>
        <button className="gd-btn" onClick={onDone}>Начать</button>
      </div>
    </div>
  );
}
