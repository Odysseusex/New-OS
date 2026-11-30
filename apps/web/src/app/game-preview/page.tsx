"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClubGameDto, GAME_STREAK_BONUS, LOYALTY_ADMIN_ROLES, LOYALTY_MANAGE_ROLES, LoyaltyMemberDto } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Art, Flame, Mascot, MiniFlame, SetBlock } from "@/components/game/parts";
import { agreedGameSets } from "@/lib/game-agreed";
import { useFx } from "../app/igra/fx";
import { Tower } from "../app/igra/tower";

type Game = ClubGameDto & { memberName: string | null };
type Pick = { id: string; name: string | null; phoneTail: string; checks: number };

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const MONTH_NAMES = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const plural = (n: number, one: string, few: string, many: string) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const weeksWord = (n: number) => plural(n, "неделя", "недели", "недель");
const daysWord = (n: number) => plural(n, "день", "дня", "дней");

export default function GamePreviewPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [picks, setPicks] = useState<Pick[]>([]);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<"home" | "game" | "album" | "gifts">("home");
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef);
  const [best, setBest] = useState(0);
  const noop = useCallback(() => {}, []);
  const [filling, setFilling] = useState(false);
  // The rules are told once, on the first visit, and stay behind the «?» — never as text on the cards.
  const [help, setHelp] = useState(false);
  useEffect(() => {
    try { if (!localStorage.getItem("gd.intro.seen")) setHelp(true); } catch { /* private window */ }
  }, []);
  const closeHelp = () => { setHelp(false); try { localStorage.setItem("gd.intro.seen", "1"); } catch { /* private window */ } };

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login?next=/game-preview");
  }, [isLoading, user, router]);

  const allowed = !!user && LOYALTY_MANAGE_ROLES.includes(user.role);
  useEffect(() => {
    if (!allowed) return;
    api.game.previewMembers().then((rows) => {
      setPicks(rows);
      const asked = new URLSearchParams(window.location.search).get("m");
      setMemberId((now) => now ?? asked ?? rows[0]?.id ?? null);
      if (!asked && !rows.length) setPicking(true);
    }).catch((e) => setError(e instanceof ApiError ? e.message : "Не удалось загрузить клиентов"));
  }, [allowed]);

  const load = useCallback((id: string) => {
    setLoading(true); setError(null);
    api.game.preview(id).then(setGame).catch((e) => { setGame(null); setError(e instanceof ApiError ? e.message : "Не удалось загрузить игру"); }).finally(() => setLoading(false));
  }, []);
  useEffect(() => { if (memberId && allowed) load(memberId); }, [memberId, allowed, load]);

  // One press puts the agreed 17 cards in place (the owner's own press: it writes the game's settings).
  const fillAgreed = async () => {
    setFilling(true); setError(null);
    try {
      const sets = agreedGameSets(await api.products.list());
      if (!sets.length) throw new ApiError("Товары из согласованного списка не найдены");
      await api.game.save(sets);
      if (memberId) load(memberId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось сохранить карточки");
    } finally {
      setFilling(false);
    }
  };

  if (isLoading || !user) return <div className="gd-app"><p className="gd-empty">Загрузка…</p></div>;
  if (!allowed) return <div className="gd-app"><p className="gd-empty">Предпросмотр игры открыт руководителю.<br /><Link href="/" className="gd-link">Вернуться в программу</Link></p></div>;

  const pickLabel = game ? (game.memberName || "Клиент") : "Выбрать клиента";

  return (
    <div className="gd-app">
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>
      <button className="gd-preview-bar" onClick={() => setPicking(true)}>
        <span>Предпросмотр · клиенты этого не видят</span>
        <b>{pickLabel} ▾</b>
      </button>

      <div className="gd-scroll">
        {game && game.enabled && (
          <div className="gd-top">
            <span className="gd-chip fire"><MiniFlame /> {game.streak.weeks}</span>
            <span className="gd-chip pts" style={{ marginLeft: "auto" }}>{game.opened}<small>из {game.total} карточек</small></span>
          </div>
        )}
        {error && <div className="gd-empty">{error}</div>}
        {loading && !game && <div className="gd-empty">Загрузка…</div>}
        {game && !game.enabled && (
          <div className="gd-empty">
            <Mascot size={140} mood="hi" /><br />
            Карточки игры ещё не сохранены —<br />поэтому показывать пока нечего.
            {LOYALTY_ADMIN_ROLES.includes(user.role) ? (
              <>
                <button className="gd-btn" style={{ marginTop: 18 }} disabled={filling} onClick={fillAgreed}>
                  {filling ? "Сохраняю…" : "Поставить 17 карточек"}<small>по согласованному списку</small>
                </button>
                <Link href="/customers?tab=game" className="gd-link">Выбрать товары вручную</Link>
              </>
            ) : <><br />Сохранить их может владелец: Клиенты → «Игра».</>}
          </div>
        )}
        {!game && !loading && !error && !memberId && <div className="gd-empty">Нажмите на тёмную полосу сверху и выберите клиента.</div>}
        {game && game.enabled && tab === "home" && <Home game={game} onHelp={() => setHelp(true)} />}
        {game && game.enabled && tab === "game" && (
          <>
            <p className="gd-sub" style={{ margin: "0 0 10px" }}>В предпросмотре попытки не тратятся и результат клиенту не записывается. Рейтинг пока пример.</p>
            <Tower fx={fx} tries={3} best={best} onStart={noop} onScore={(score) => setBest((b) => Math.max(b, score))} onBuy={noop} />
          </>
        )}
        {game && game.enabled && tab === "album" && <Album game={game} />}
        {game && game.enabled && tab === "gifts" && <Gifts game={game} />}
      </div>

      {game && game.enabled && (
        <div className="gd-tabs">
          {([["home", "Пекарня"], ["game", "Игра"], ["album", "Коллекция"], ["gifts", "Подарки"]] as const).map(([id, label]) => (
            <button key={id} className={`gd-tab${tab === id ? " on" : ""}`} onClick={() => { fx.tap(); setTab(id); }}>
              {id === "home" ? <MiniFlame size={26} /> : id === "game" ? <Art name="norwegian" size={28} /> : id === "album" ? <Art name="vatrushka" size={28} /> : <Art name="gift" size={26} />}
              {label}
            </button>
          ))}
        </div>
      )}

      {help && game?.enabled && <Help onClose={closeHelp} />}
      {picking && <Picker picks={picks} onClose={() => setPicking(false)} onPick={(id) => { setPicking(false); setGame(null); setMemberId(id); setTab("home"); }} />}
    </div>
  );
}

const PHRASES = {
  done: ["{n} подряд. Ты в ударе!", "Вот это серия! Так держать.", "Огонёк доволен. И я тоже!", "С тобой тепло. До встречи на следующей неделе!"],
  waiting: ["Огонёк проголодался! Загляни до воскресенья.", "Я соскучился! Осталось {d}.", "Серия {n} — жалко терять. Забеги к нам!", "Погаснет огонёк — пропадут и баллы за него."],
  week: ["Новая неделя! Огонёк ждёт тебя.", "Привет! Серия {n} — продолжим?", "Загляни к нам на этой неделе — огонёк подрастёт."],
  start: ["Привет! Зажжём огонёк?", "Одна покупка с картой — и огонёк загорится."],
};

function Home({ game, onHelp }: { game: Game; onHelp: () => void }) {
  const { streak, season } = game;
  const bonus = game.streakBonus;
  const focus = useMemo(() => {
    const open = game.sets.filter((s) => !s.complete && s.cards.length);
    return open.sort((a, b) => a.cards.filter((c) => !c.opened).length - b.cards.filter((c) => !c.opened).length)[0] ?? game.sets[0];
  }, [game.sets]);
  const todayCard = game.sets.flatMap((s) => s.cards).find((c) => c.id === game.openedToday);
  // The flame is in danger only near the end of the week; on Monday nobody needs a warning.
  const urgent = !streak.thisWeekDone && streak.weeks > 0 && streak.daysLeft <= 3;
  const mood = streak.thisWeekDone ? "joy" : urgent ? "worry" : "hi";
  // The mascot says something different each day, so the screen does not read like a notice board.
  const say = useMemo(() => {
    const pool = streak.thisWeekDone ? PHRASES.done : urgent ? PHRASES.waiting : streak.weeks > 0 ? PHRASES.week : PHRASES.start;
    const day = Math.floor(Date.now() / 86_400_000);
    return pool[day % pool.length].replace("{n}", `${streak.weeks} ${weeksWord(streak.weeks)}`).replace("{d}", `${streak.daysLeft} ${daysWord(streak.daysLeft)}`);
  }, [streak.thisWeekDone, streak.weeks, streak.daysLeft, urgent]);
  const month = MONTH_NAMES[Number(season.key.slice(5, 7)) - 1];
  return (
    <>
      <div className="gd-hero">
        <Mascot size={112} mood={mood} />
        <div className="gd-bubble">{say}</div>
      </div>

      <div className="gd-card gd-streak">
        <div className="gd-streak-head">
          <h3>Огонёк</h3>
          {bonus.percent > 0 && <span className="gd-pill">+{bonus.percent} % баллов</span>}
          <button className="gd-help" onClick={onHelp} aria-label="Как это работает">?</button>
        </div>
        <div className="gd-streak-main">
          <span className="gd-streak-num">{streak.weeks}</span>
          <span className="gd-streak-word">{weeksWord(streak.weeks)}<br />подряд</span>
          <Flame size={Math.min(74 + streak.weeks * 3, 104)} />
        </div>
        <div className="gd-weeks">
          {Array.from({ length: 5 }, (_, i) => {
            const n = Math.max(1, streak.weeks - 2) + i;
            const step = GAME_STREAK_BONUS.find((x) => x.weeks === n);
            return <div key={n} className={`gd-week${n <= streak.weeks ? " on" : n === streak.weeks + 1 ? " now" : ""}`}>{n <= streak.weeks ? <MiniFlame size={20} /> : step ? `+${step.percent}%` : n}</div>;
          })}
        </div>
        {urgent && <div className="gd-warn"><i />До воскресенья {streak.daysLeft} {daysWord(streak.daysLeft)} — успей заглянуть</div>}
        {streak.best > streak.weeks && <p className="gd-best">Рекорд: {streak.best} {weeksWord(streak.best)}</p>}
      </div>

      {todayCard && (
        <div className="gd-card gd-today">
          <Art name={todayCard.picture ?? "gift"} size={56} />
          <div><b>Новая карточка: «{todayCard.name}»</b>
{game.heldBackToday > 0 && <span>Ещё {game.heldBackToday} — в другой день</span>}
          </div>
        </div>
      )}

      <p className="gd-season">Коллекция · {month} · до конца {season.daysLeft} {daysWord(season.daysLeft)}</p>
      {focus && <SetBlock name={focus.name} gift={focus.gift} giftPicture={focus.giftPicture} cards={focus.cards} tone={game.sets.indexOf(focus)} />}
    </>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="gd-sheet" onClick={onClose}>
      <div className="gd-sheet-in gd-rules" onClick={(e) => e.stopPropagation()}>
        <h3>Как это работает</h3>
        <div className="gd-rule">
          <Flame size={40} />
          <div><b>Огонёк</b><span>Покупка с картой каждую неделю. Чем дольше серия, тем больше баллов:</span>
            <p>{GAME_STREAK_BONUS.map((x) => <i key={x.weeks}>{x.weeks} {weeksWord(x.weeks)} <b>+{x.percent} %</b></i>)}</p>
          </div>
        </div>
        <div className="gd-rule">
          <Art name="vatrushka" size={44} />
          <div><b>Коллекция</b><span>Купил новое — открылась карточка, одна в день. Собрал набор — подарок. Каждый месяц коллекция новая.</span></div>
        </div>
        <div className="gd-rule">
          <Art name="norwegian" size={44} />
          <div><b>Игра</b><span>Одна попытка в день и ещё две за каждую покупку.</span></div>
        </div>
        <button className="gd-btn" onClick={onClose}>Понятно</button>
      </div>
    </div>
  );
}

function Album({ game }: { game: Game }) {
  const [, m, d] = game.season.endDay.split("-").map(Number);
  return (
    <>
      <h1 className="gd-h1">Коллекция</h1>
<p className="gd-sub" style={{ margin: 0 }}>Открыто {game.opened} из {game.total} · до {d} {MONTHS[m - 1]}</p>
      {game.sets.map((s, i) => <SetBlock key={s.id} name={s.name} gift={s.gift} giftPicture={s.giftPicture} cards={s.cards} tone={i} />)}
    </>
  );
}

function Gifts({ game }: { game: Game }) {
  const done = game.sets.filter((s) => s.complete && s.gift);
  return (
    <>
      <h1 className="gd-h1">Подарки</h1>
      {done.length === 0 && <div className="gd-empty"><Art name="gift" size={84} /><br />Подарков пока нет.<br />Собери набор — и получишь подарок.</div>}
      {done.map((s) => (
        <div className="gd-coupon" key={s.id}><Art name={s.giftPicture ?? "gift"} size={60} /><div><b>{s.gift}</b><span>За набор «{s.name}»</span></div><em>Купон</em></div>
      ))}
      {done.length > 0 && <p className="gd-sub">Сам купон и его сканирование на кассе — следующий шаг, он ещё не построен.</p>}
    </>
  );
}

function Picker({ picks, onPick, onClose }: { picks: Pick[]; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<LoyaltyMemberDto[] | null>(null);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 3) { setFound(null); return; }
    let live = true;
    const t = setTimeout(() => api.loyalty.list(text).then((r) => { if (live) setFound(r.items.slice(0, 20)); }).catch(() => { if (live) setFound([]); }), 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <div className="gd-sheet" onClick={onClose}>
      <div className="gd-sheet-in" onClick={(e) => e.stopPropagation()}>
        <h3>Чьими глазами смотреть</h3>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или номер телефона" inputMode="search" />
        <div className="gd-sheet-list">
          {found
            ? found.length === 0 ? <p className="gd-sub">Никого не нашли</p>
              : found.map((m) => <button key={m.id} onClick={() => onPick(m.id)}><b>{m.name || "Без имени"}</b><span>…{m.phone.slice(-4)}</span></button>)
            : (
              <>
                <p className="gd-sub">Больше всего чеков в этом месяце</p>
                {picks.length === 0 && <p className="gd-sub">В этом месяце чеков с картой ещё нет</p>}
                {picks.map((m) => <button key={m.id} onClick={() => onPick(m.id)}><b>{m.name || "Без имени"}</b><span>…{m.phoneTail} · чеков: {m.checks}</span></button>)}
              </>
            )}
        </div>
      </div>
    </div>
  );
}
