"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { PRODUCTS, SECTIONS, type Section } from "../demo/products";
import { PlayLevel } from "../igra/m3/level";
import { Sound } from "../igra/m3/sound";
import { useFx } from "../igra/fx";
import "../igra/m3/m3.css";
import type { Drop, Stage } from "./stage";
import { buzz, isMuted, mute, snd, wake } from "./sound";
import { FL, FLAVOURS, flavourOf, GLAZES, TOPS, type Top } from "./sweets";
import { FIRST, giftAt, layersFor, load, plural, save, START, type State } from "./store";
import { CakeI, CloseI, CupI, KnifeI, MuteI, QrI, SendI, ShopI, SoundI, TasteI, UndoI } from "./icons";
import { CONTEST } from "./contest";

type Tab = "home" | "tastes" | "shop" | "contest";
type Phase = null | "tower" | "again" | "glaze" | "tops" | "name" | "show" | "m3" | "real" | "wish" | "slice";
const photo = (id: string, small = true) => `/site/app/photo/${id}${small && !/-(half|slice)$/.test(id) ? "-s" : ""}.webp`, art = (n: string) => `/site/app/tort/${n}.webp`;
const money = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ") + " ₸";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mixUp = (a: string[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export default function Page() {
  const [s, setS] = useState<State>(START), sr = useRef(s); sr.current = s;
  const patch = useCallback((f: (s: State) => Partial<State>) => { const n = { ...sr.current, ...f(sr.current) }; sr.current = n; save(n); setS(n); }, []);
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), tick = useRef<HTMLLabelElement>(null), foot = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false), [ready, setReady] = useState(false), [tab, setTab] = useState<Tab>("home"), [phase, setPhaseS] = useState<Phase>(null), ph = useRef<Phase>(null);
  const [bg, setBg] = useState("honey"), [count, setCount] = useState(0), [word, setWord] = useState<{ t: string; k: number } | null>(null), [intro, setIntro] = useState(false), [quiet, setQuiet] = useState(false);
  const [glaze, setGlaze] = useState<string | null>(null), [poured, setPoured] = useState(false), [top, setTop] = useState<Top>("rosette"), hist = useRef<{ t: Top; n: number }[]>([]), [nm, setNm] = useState("");
  const [sheet, setSheet] = useState<null | "qr" | "gift" | { coupon: string; name: string }>(null), [basket, setBasket] = useState<Record<string, number>>({}), [sec, setSec] = useState<Section>("cakes"), [cutDone, setCut] = useState(false), [fresh, setFresh] = useState<string | null>(null), [earned, setEarned] = useState(false);
  const setPhase = (p: Phase) => { ph.current = p; setPhaseS(p); };
  const say = (t: string) => setWord({ t, k: Date.now() + Math.random() });
  const gift = giftAt(s.gift), left = gift.need - s.real.length;

  /* ---------- the stand at home ---------- */
  const home = useCallback(() => {
    const st = stage.current, c = sr.current; if (!st) return; setPhase(null); setFresh(null); setCount(0); st.room(150, 330); st.show({ layers: c.real.map((f) => ({ f })), tops: [] }, giftAt(c.gift).need - c.real.length); setBg(c.real[c.real.length - 1] ?? "honey");
    if (c.wait.length && c.real.length && c.real.length < giftAt(c.gift).need) window.setTimeout(() => !ph.current && bring(), 450);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const bring = () => {
    const st = stage.current!, c = sr.current, f = c.wait[0]; if (!f) return; setTab("home"); setPhase("real"); setFresh(c.open.includes(f) ? null : f); st.room(150, 120);
    st.add(f, async () => {
      patch((o) => ({ real: [...o.real, f], wait: o.wait.slice(1), open: o.open.includes(f) ? o.open : [...o.open, f], tops: bonusTops(o, f) })); setBg(f); setFresh(null); await sleep(750);
      const n = sr.current; if (n.real.length >= giftAt(n.gift).need) { st.stop(); st.setGhosts(0); st.mode = "view"; st.room(120, 190); setPhase("slice"); st.glazeStart(f === "chocolate" ? "white" : "dark", () => { snd.win(); st.light(3); setPhase("wish"); }); st.pour(true); } else if (n.wait.length) bring(); else home();
    });
  };
  /** A flavour tried for the first time brings its own decoration. */
  const bonusTops = (o: State, f: string) => { const t = TOPS.find((x) => x.needs === f); return t && !o.open.includes(f) ? { ...o.tops, [t.id]: (o.tops[t.id] ?? 0) + 3 } : o.tops; };

  useEffect(() => {
    let off = false; const c = load(); setS(c); sr.current = c; setQuiet(isMuted());
    void Promise.all([import("./stage"), document.fonts.load("40px Forum", "Айгуль").catch(() => null)]).then(([m]) => {
      if (off || !canvas.current) return; let st: Stage; try { st = new m.Stage(canvas.current); } catch { setBroken(true); return; } stage.current = st; canvas.current.addEventListener("webglcontextlost", () => location.reload()); st.haptic = tick.current; if (location.search.includes("probe")) Object.assign(window, { __st: st });
      setReady(true); if (!c.seen) { setIntro(true); tower(true); } else home();
    });
    const fit = () => stage.current?.resize(); window.addEventListener("resize", fit);
    return () => { off = true; window.removeEventListener("resize", fit); stage.current?.dispose(); stage.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (stage.current) stage.current.paused = tab !== "home" || phase === "m3"; }, [tab, phase]);

  /* ---------- the game ---------- */
  const tower = (first = false) => {
    const st = stage.current!; setTab("home"); setPhase("tower"); setCount(1); setWord(null); hist.current = []; setGlaze(null); setPoured(false); setCut(false); st.room(0, 0);
    const list = mixUp(sr.current.open); setBg(list[0]);
    st.tower(list, first ? 4 : 1, async (d: Drop) => {
      if (!d.end) { setCount(d.count); setBg(list[(d.count - 1) % list.length]); if (d.perfect) say(d.streak > 5 ? "Мастер!" : d.streak > 2 ? `Идеально ×${d.streak}` : "Идеально"); if (d.count === FIRST && !sr.current.real.length) { say("Первый слой твой!"); snd.coin(); } return; }
      await sleep(1000); if (ph.current !== "tower") return; const n = st.layers.length; patch((o) => ({ best: Math.max(o.best, n) }));
      if (n < 3) { setPhase("again"); return; }
      setEarned(!sr.current.real.length && (first || n >= FIRST)); setPhase("glaze"); st.stop(); st.mode = "view"; st.room(90, 270); pickGlaze("dark");
    });
  };
  const pickGlaze = (id: string) => { if (stage.current && !(glaze && poured)) { setGlaze(id); setPoured(false); stage.current.glazeStart(id, () => { setPoured(true); snd.win(); window.setTimeout(() => { if (ph.current !== "glaze") return; setPhase("tops"); stage.current!.mode = "tops"; stage.current!.room(70, 250); }, 550); }); } };
  const place = (x: number, y: number) => { const st = stage.current!, free = top === "rosette", have = free ? 9 : sr.current.tops[top] ?? 0; if (!have) return snd.lose(); const n = st.touch(x, y, top); if (n) { hist.current.push({ t: top, n }); if (!free) patch((o) => ({ tops: { ...o.tops, [top]: Math.max(0, (o.tops[top] ?? 0) - 1) } })); } };
  const undo = () => { const h = hist.current.pop(); if (!h) return; stage.current!.undo(h.n); snd.tap(); if (h.t !== "rosette") patch((o) => ({ tops: { ...o.tops, [h.t]: (o.tops[h.t] ?? 0) + 1 } })); };
  const finish = (name: string) => { const st = stage.current!; st.mode = "view"; st.room(150, earned ? 250 : 180); st.setName(name); st.auto = 0.35; setPhase("show"); snd.win(); buzz([20, 40, 30], tick.current); const spec = st.spec(); patch((o) => ({ seen: true, mine: !o.mine || spec.layers.length >= o.mine.layers.length ? spec : o.mine, sent: !o.mine || spec.layers.length >= o.mine.layers.length ? false : o.sent })); };
  const decorated = () => { if (sr.current.name) finish(sr.current.name); else { setPhase("name"); stage.current!.mode = "view"; stage.current!.room(90, 280); } };
  const leaveShow = () => { if (earned) { setEarned(false); const f = stage.current!.layers[0]?.f ?? "honey"; patch(() => ({ real: [f] })); } home(); };
  const share = async () => { const st = stage.current!, b = await st.photo(FLbg(bg), `Торт ${sr.current.name}`, "ar-amir.com"); if (!b) return; const f = new File([b], "tort.jpg", { type: "image/jpeg" }); try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch { return; } const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "tort.jpg"; a.click(); };

  /* ---------- candles: blow into the phone, or touch them ---------- */
  const mic = useRef<MediaStream | null>(null);
  const blown = async () => { if (ph.current !== "wish") return; mic.current?.getTracks().forEach((t) => t.stop()); mic.current = null; const st = stage.current!; setPhase("slice"); st.blow(); buzz([16, 30, 16], tick.current); await sleep(1100); st.cut(); await sleep(1500); snd.win(); setSheet("gift"); };
  const listen = async () => {
    try {
      const m = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); mic.current = m; const A = window.AudioContext, c = new A(), an = c.createAnalyser(); an.fftSize = 512; c.createMediaStreamSource(m).connect(an); const d = new Uint8Array(512); let hot = 0; say("Дуй!");
      const loop = () => { if (!mic.current) return void c.close(); an.getByteTimeDomainData(d); let e = 0; for (let i = 0; i < d.length; i++) e += Math.abs(d[i] - 128); hot = e / 512 > 13 ? hot + 1 : Math.max(0, hot - 1); if (hot > 13) void blown(); requestAnimationFrame(loop); }; loop();
    } catch { void blown(); }
  };
  const take = (id: string, name: string) => { const cp = { id, name, at: Date.now() }; snd.coin(); patch((o) => ({ coupons: [cp, ...o.coupons], gift: o.gift + 1, real: [] })); setSheet({ coupon: id, name }); };

  /* ---------- the shop ---------- */
  const items = useMemo(() => Object.entries(basket).filter(([, n]) => n).map(([id, n]) => ({ p: PRODUCTS.find((x) => x.id === id)!, n })), [basket]), sum = items.reduce((a, i) => a + i.p.price * i.n, 0), gain = layersFor(sum);
  const pay = async () => { setSheet("qr"); await sleep(1500); snd.coin(); buzz([20, 40, 20], tick.current); const all = items.flatMap((i) => Array.from({ length: i.n }, () => i.p)).sort((a, b) => b.price - a.price).map((p) => flavourOf(p.id)), pick = [...Array.from(new Set(all.filter((f) => f !== "vanilla"))), ...all].slice(0, gain); patch((o) => ({ wait: [...o.wait, ...pick], points: o.points + Math.round(sum * 0.03), votes: o.votes + 1 })); setBasket({}); setSheet(null); setTab("home"); home(); };

  const press = (e: React.PointerEvent) => { wake(); const p = ph.current; if (p === "tower" || p === "real") { setIntro(false); stage.current?.tap(); return; } if (p === "glaze") { stage.current?.pour(true); } stage.current?.down(e.clientX); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); };
  const lift = (e: React.PointerEvent) => { const t = stage.current?.up(); if (ph.current === "glaze") stage.current?.pour(false); if (t && ph.current === "tops") place(e.clientX, e.clientY); if (t && ph.current === "wish") void blown(); };
  const go = (t: Tab) => { wake(); snd.tap(); setTab(t); if (t === "home" && !phase) home(); };
  const FLbg = (id: string): [string, string] => FL[id].bg;
  const c = phase === "wish" ? ["#4a2333", "#1d0b12"] : FLbg(bg), tops = TOPS.filter((t) => !t.needs || s.open.includes(t.needs));
  const headline = !s.real.length ? [`Построй ${FIRST} слоёв`, "Первый слой настоящего торта — твой"] : [`Ещё ${left} ${plural(left, "покупка", "покупки", "покупок")}`, `и ${gift.name.toLowerCase()} — в подарок`];

  return (
    <div className="tt-app" style={{ "--c1": c[0], "--c2": c[1] } as React.CSSProperties}>
      <label className="tt-haptic" ref={tick} aria-hidden><input type="checkbox" {...{ switch: "" }} tabIndex={-1} /></label>
      <div className={`tt-in ${phase === "wish" ? "dark" : ""}`}>
        <canvas ref={canvas} className="tt-stage" onPointerDown={press} onPointerMove={(e) => stage.current?.dragTo(e.clientX)} onPointerUp={lift} onPointerCancel={() => { stage.current?.up(); stage.current?.pour(false); }} />

        {!phase && tab === "home" && ready && (
          <>
            <div className="tt-top"><button className="tt-round" aria-label="Звук" onClick={() => { wake(); mute(!quiet); setQuiet(!quiet); }}>{quiet ? <MuteI /> : <SoundI />}</button><button className="tt-pts" onClick={() => setSheet("qr")}>{s.points.toLocaleString("ru-RU")} баллов</button></div>
            <div className="tt-head thru"><h1>{headline[0]}</h1><p>{headline[1]}</p></div>
            <div className="tt-foot" ref={foot}>
              <button className="tt-goal" onClick={() => go("shop")}><img src={photo(gift.pick[0][0])} alt="" /><span style={{ flex: 1 }}><b>{gift.name}</b><small>{s.real.length ? `${s.real.length} из ${gift.need} слоёв готово` : `Торт из ${gift.need} слоёв`}</small><span className="tt-bar">{Array.from({ length: gift.need }, (_, i) => <i key={i} className={i < s.real.length ? "on" : ""} />)}</span></span></button>
              <div className="tt-row"><button className="tt-btn" onClick={() => { wake(); snd.tap(); tower(); }}>Строить торт</button><button className="tt-btn lite sq" onClick={() => { wake(); setPhase("m3"); }}><i />Три<br />в ряд</button></div>
            </div>
          </>
        )}

        {phase && phase !== "m3" && phase !== "show" && phase !== "wish" && phase !== "slice" && phase !== "real" && !intro && s.seen && <div className="tt-top"><button className="tt-round" aria-label="Выйти" onClick={() => { snd.tap(); home(); }}><CloseI /></button></div>}
        {phase === "tower" && intro && <><h1 className="tt-title">Построй<br />свой торт</h1><div className="tt-tapme">Нажми!</div></>}
        {phase === "tower" && !intro && <><div className={`tt-count hop`} key={count}>{count}</div>{!s.real.length && s.seen && count < FIRST && <div className="tt-goalline">Ещё {FIRST - count} — и первый слой твой</div>}</>}
        {word && (phase === "tower" || phase === "wish") && <div className="tt-word" key={word.k}>{word.t}</div>}
        {phase === "again" && <div className="tt-tray"><h2>Мимо! Ещё раз?</h2><button className="tt-btn" onClick={() => tower()}>Ещё раз</button></div>}
        {phase === "glaze" && <div className="tt-tray"><div className="tt-line">{GLAZES.filter((g) => !g.needs || s.open.includes(g.needs)).map((g) => <button key={g.id} className={`tt-sw ${glaze === g.id ? "on" : ""}`} onClick={() => { snd.tap(); pickGlaze(g.id); }}><i style={{ background: g.color }} />{g.name}</button>)}</div><button className="tt-btn" onPointerDown={() => { wake(); stage.current?.pour(true); }} onPointerUp={() => stage.current?.pour(false)} onPointerLeave={() => stage.current?.pour(false)} onContextMenu={(e) => e.preventDefault()}>Держи и лей</button></div>}
        {phase === "tops" && <div className="tt-tray"><div className="tt-line">{tops.map((t) => { const n = t.id === "rosette" ? null : s.tops[t.id] ?? 0; return <button key={t.id} className={`tt-sw ${top === t.id ? "on" : ""} ${n === 0 ? "off" : ""}`} onClick={() => { snd.tap(); setTop(t.id); }}><span className="pic" style={{ backgroundImage: `url(${art("t-" + t.id)})` }} />{t.name}{n !== null && <u>{n}</u>}</button>; })}</div><div className="tt-row"><button className="tt-btn ghost" style={{ flex: "none", width: 66, background: "#f8efe6", padding: 0 }} aria-label="Отменить" onClick={undo}><span style={{ width: 26, display: "block" }}><UndoI /></span></button><button className="tt-btn" onClick={() => { snd.tap(); decorated(); }}>Готово</button></div></div>}
        {phase === "tops" && <div className="tt-goalline" style={{ fontSize: 21, fontWeight: 900 }}>Нажимай на торт</div>}
        {phase === "name" && <form className="tt-tray" onSubmit={(e) => { e.preventDefault(); const n = nm.trim(); if (!n) return; patch(() => ({ name: n })); (document.activeElement as HTMLElement)?.blur(); finish(n); }}><h2>Чей это торт?</h2><input className="tt-name" value={nm} maxLength={14} placeholder="Твоё имя" autoComplete="given-name" onChange={(e) => setNm(e.target.value)} /><button className="tt-btn" disabled={!nm.trim()}>Подписать</button></form>}
        {phase === "show" && <><div className="tt-head thru"><h1>Торт {s.name}</h1><p>{count} {plural(count, "слой", "слоя", "слоёв")}{count >= s.best && count > 3 ? " · рекорд" : ""}</p></div>
          <div className="tt-foot" style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}>
            {earned && <div className="tt-goal"><img src={photo(gift.pick[0][0])} alt="" /><span><b>Первый слой твой</b><small>Собери ещё {gift.need - 1} и забирай {gift.take} в магазине</small></span></div>}
            <div className="tt-row">{!cutDone && <button className="tt-btn lite" onClick={() => { wake(); setCut(true); stage.current!.cut(); }}><span style={{ width: 26 }}><KnifeI /></span>Отрезать</button>}<button className="tt-btn lite" onClick={() => void share()}><span style={{ width: 25 }}><SendI /></span>Отправить</button></div>
            <button className="tt-btn" onClick={() => { snd.tap(); leaveShow(); }}>{earned ? "Забрать слой" : "Готово"}</button>
          </div></>}
        {phase === "real" && <><div className="tt-head thru"><h1>{fresh ? "Новый вкус!" : "Твой слой"}</h1><p>{FL[s.wait[0]]?.name}</p></div><div className="tt-tapme">Нажми!</div></>}
        {phase === "wish" && <><div className="tt-head thru"><h1>Загадай желание</h1><p>и задуй свечи</p></div><div className="tt-foot" style={{ bottom: "calc(22px + env(safe-area-inset-bottom))" }}><button className="tt-btn lite" onClick={() => void listen()}>Подуть в телефон</button></div></>}

        {tab !== "home" && (
          <div className="tt-page" key={tab}>
            {tab === "tastes" && <><h1>Вкусы</h1><p>Попробовал в магазине — можешь печь. Открыто {s.open.length} из {FLAVOURS.length}</p><div className="tt-grid">{FLAVOURS.map((f) => { const on = s.open.includes(f.id); return <button key={f.id} className={`tt-fl ${on ? "" : "shut"}`} style={{ background: `linear-gradient(${f.bg[0]}, ${f.bg[1]})` }} onClick={() => { if (on) return; const p = PRODUCTS.find((x) => f.from.includes(x.id)); if (p) setSec(p.section); go("shop"); }}><img src={art("f-" + f.id)} alt="" /><b style={on && ["chocolate", "cherry"].includes(f.id) ? { color: "#fff" } : undefined}>{f.name}</b>{!on && <small>Попробуй {f.hint}</small>}</button>; })}</div></>}
            {tab === "shop" && <><h1>Магазин</h1><p>{money(1000)} в чеке — это слой твоего торта</p><div className="tt-chips">{SECTIONS.map((x) => <button key={x.key} className={sec === x.key ? "on" : ""} onClick={() => { snd.tap(); setSec(x.key); }}>{x.label}</button>)}</div><div className="tt-grid" style={{ paddingBottom: 74 }}>{PRODUCTS.filter((p) => p.section === sec).map((p) => { const f = FL[flavourOf(p.id)], n = basket[p.id] ?? 0, isNew = !s.open.includes(f.id); return <button key={p.id} className={`tt-good ${n ? "in" : ""}`} onClick={() => { wake(); snd.plop(n); setBasket((b) => ({ ...b, [p.id]: (n + 1) % 6 })); }}><img src={photo(p.id)} alt="" loading="lazy" />{f.id !== "vanilla" && <span style={{ background: isNew ? "#2b130b" : f.bg[0], color: isNew ? "#fff" : undefined }}>{isNew ? "новый вкус" : f.name}</span>}<b>{p.name}</b><div className="r">{money(p.price)}<i>{n || "+"}</i></div></button>; })}</div></>}
            {tab === "contest" && <><div className="tt-prize"><img src={art("c-winner")} alt="" /><h2>Лучший торт испечём</h2><p>И поставим на витрину с именем автора</p>{s.sent ? <button className="tt-btn lite" disabled>Твой торт на конкурсе</button> : <button className="tt-btn" onClick={() => { snd.win(); if (s.mine) patch(() => ({ sent: true })); else { setTab("home"); tower(); } }}>{s.mine ? "Отправить мой торт" : "Построить торт"}</button>}</div><h1 style={{ fontSize: 27, fontWeight: 900, letterSpacing: "-.04em", marginBottom: 4 }}>Чей лучше?</h1><p>{s.votes ? `У тебя ${s.votes} ${plural(s.votes, "голос", "голоса", "голосов")}. Покупка — ещё один` : "Голоса кончились. Покупка — ещё один"}</p><div className="tt-grid">{CONTEST.map((k) => { const v = s.voted[k.id] ?? 0; return <div key={k.id} className="tt-cake" style={{ background: `linear-gradient(${FL[k.bg].bg[0]}, ${FL[k.bg].bg[1]})` }}><img src={art("c-" + k.id)} alt="" /><b>{k.title}</b><small>{k.by}</small><button className={`v ${v ? "on" : ""}`} disabled={!s.votes} onClick={() => { snd.coin(); patch((o) => ({ votes: o.votes - 1, voted: { ...o.voted, [k.id]: v + 1 } })); }}>♥ {k.votes + v}</button></div>; })}</div><p className="tt-note">Имена и голоса здесь для примера</p></>}
          </div>
        )}
        {tab === "shop" && sum > 0 && <div className="tt-pay"><button className="tt-btn" style={{ width: "100%" }} onClick={() => (gain ? void pay() : undefined)} disabled={false}>{gain ? `Купить · ${money(sum)} · +${gain} ${plural(gain, "слой", "слоя", "слоёв")}` : `Ещё ${money(1000 - sum)} до слоя`}</button></div>}
        {(!phase || tab !== "home") && ready && <nav className="tt-tabs"><button className={tab === "home" ? "on" : ""} onClick={() => go("home")}><CakeI />Мой торт</button><button className={tab === "tastes" ? "on" : ""} onClick={() => go("tastes")}><TasteI />Вкусы</button><button className="qr" aria-label="Моя карта" onClick={() => { wake(); snd.tap(); setSheet("qr"); }}><QrI /></button><button className={tab === "shop" ? "on" : ""} onClick={() => go("shop")}><ShopI />Магазин</button><button className={tab === "contest" ? "on" : ""} onClick={() => go("contest")}><CupI />Конкурс</button></nav>}

        {phase === "m3" && <Match s={s} patch={patch} quiet={quiet} onExit={() => home()} />}
        {sheet && (
          <div className="tt-veil" onClick={(e) => e.target === e.currentTarget && sheet === "qr" && setSheet(null)}>
            {sheet === "qr" && <div className="tt-sheet"><div className="tt-card"><span>{s.name || "Моя карта"}<b>{s.points.toLocaleString("ru-RU")}</b>баллов</span><span>Бронза</span></div><div className="tt-qr"><QRCodeSVG value="7010000000482913" size={214} fgColor="#2b130b" /></div><p>Покажи на кассе</p>{s.coupons.slice(0, 3).map((k) => <button key={k.at} className="tt-goal" style={{ background: "#fbf1e7" }} onClick={() => setSheet({ coupon: k.id, name: k.name })}><img src={photo(k.id)} alt="" /><span><b>{k.name}</b><small>Подарок ждёт в магазине</small></span></button>)}<button className="tt-btn" onClick={() => setSheet(null)}>Закрыть</button></div>}
            {sheet === "gift" && <div className="tt-sheet"><h2>Торт готов.<br />Выбирай подарок</h2><div className="tt-picks">{gift.pick.map(([id, n]) => <button key={id} onClick={() => take(id, n)}><img src={photo(id)} alt="" />{n}</button>)}</div><p>Настоящий, с нашей полки</p></div>}
            {typeof sheet === "object" && <div className="tt-sheet"><img src={photo(sheet.coupon, false)} alt="" style={{ width: 172, height: 172, borderRadius: 40, objectFit: "cover", justifySelf: "center" }} /><h2>{sheet.name}</h2><div className="tt-qr"><QRCodeSVG value={`GIFT-${sheet.coupon}`} size={150} fgColor="#2b130b" /></div><p>Покажи код на кассе. С завтрашнего дня, 30 дней</p><button className="tt-btn" onClick={() => { setSheet(null); home(); }}>Отлично</button></div>}
          </div>
        )}
      </div>
      <div className={`tt-load ${ready ? "gone" : ""}`}>{broken ? <span style={{ fontSize: 22, padding: 30, textAlign: "center" }}>Этот телефон не показывает объёмную картинку</span> : "ар амир"}</div>
    </div>
  );
}

/** Three in a row: what is won there goes on the cake as decorations. */
function Match({ s, patch, quiet, onExit }: { s: State; patch: (f: (s: State) => Partial<State>) => void; quiet: boolean; onExit: () => void }) {
  const [host, setHost] = useState(false), [run, setRun] = useState(0), tick = useRef<HTMLLabelElement>(null), fx = useFx(tick, !quiet), sound = useRef<Sound>(); sound.current ??= new Sound();
  const [index, setIndex] = useState(s.level), loot = useMemo(() => { const open = TOPS.filter((t) => t.id !== "rosette" && (!t.needs || s.open.includes(t.needs))); return [open[index % open.length], open[(index * 2 + 1) % open.length === index % open.length ? (index + 1) % open.length : (index * 2 + 1) % open.length]]; }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  const got = useRef(false);
  useEffect(() => { setHost(true); sound.current!.on = !quiet; }, [quiet]);
  const next = () => { got.current = false; setIndex((i) => i + 1); setRun((r) => r + 1); }, again = () => { got.current = false; setRun((r) => r + 1); };
  return (
    <div className="gd"><label className="gd-haptic" ref={tick} aria-hidden><input type="checkbox" {...{ switch: "" }} tabIndex={-1} /></label>
      <div className="gd-app">{host && (
        <PlayLevel key={run} index={index} won={null} fx={fx} sound={sound.current!} flame={0} help={Math.min(s.lost, 4) * 3} step={null} lesson={!s.taught.length} canBuild={false} onTaught={(id) => patch((o) => ({ taught: [...o.taught, id] }))}
          onWin={() => { if (got.current) return; got.current = true; patch((o) => ({ level: o.level + 1, lost: 0, tops: { ...o.tops, [loot[0].id]: (o.tops[loot[0].id] ?? 0) + 3, [loot[1].id]: (o.tops[loot[1].id] ?? 0) + 2 } })); }}
          onLose={() => patch((o) => ({ lost: o.lost + 1 }))} onExit={(how) => (how === "next" ? next() : how === "again" ? again() : onExit())}
          ending={(win) => <div className="tt tt-loot">{win ? <><h2>Это на твой торт</h2><div className="p">{loot.map((t, i) => <span key={t.id} style={{ backgroundImage: `url(${art("t-" + t.id)})`, animationDelay: `${i * 0.12}s` }}><u>+{3 - i}</u></span>)}</div></> : <><h2>Почти!</h2><p>Дадим ещё 3 хода</p></>}<button className="tt-btn" style={{ flex: "none", maxWidth: 320 }} onClick={win ? next : again}>{win ? "Дальше" : "Ещё раз"}</button><button className="tt-btn ghost" style={{ flex: "none", maxWidth: 320 }} onClick={onExit}>К торту</button></div>} />
      )}</div>
    </div>
  );
}
