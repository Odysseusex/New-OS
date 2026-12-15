"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, CreditCard, MessageCircle, Gift, Hourglass, LogOut, Receipt, RotateCcw, Share, Sparkles, User, Wheat, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { CARD_CODE_STEP_SECONDS, LOYALTY_TIER_LABELS_RU, type ClubBirthdayDto, type ClubHistoryItemDto, type ClubInfoDto, type ClubProfileDto, type LoyaltyTierDto } from "@bakery-os/shared";
import { ClubApiError, clubApi, clubToken, pendingLogin, storageBlocked, storageGet, storageSet } from "@/lib/club-api";
import { Login } from "./_components/login";
import { ChatTab } from "./_components/chat";
import { InstallGate, installEnv, type InstallEnv } from "./_components/install";
import { useCardCode } from "./_components/card-code";
import { disablePush, enablePush, pushState, syncPush, type PushState } from "./_components/push";
import { CARD_COLORS, cardStyle, useCardColor, type CardColor } from "./_components/card-colors";
import { bonusWord, fmtDay, fmtDayTime, fmtMoney, fmtMonth, fmtPoints, greeting, prettyPhone, privacyHref } from "./_components/format";

type Tab = "card" | "history" | "chat" | "profile";
const REFRESH_MS = 60_000;
const HINT_KEY = "aa.club.installHintHidden";
const PUSH_PROMPT_KEY = "aa.club.pushPromptHidden";

export default function ClubApp() {
  const [phase, setPhase] = useState<"loading" | "login" | "in">("loading");
  const [info, setInfo] = useState<ClubInfoDto | null>(null);
  const [profile, setProfile] = useState<ClubProfileDto | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("card");
  // A phone's browser before sign-in: «add to the home screen» comes first.
  const [gate, setGate] = useState<InstallEnv | null>(null);
  const [blocked, setBlocked] = useState(false);

  const load = useCallback(async () => {
    if (!clubToken.get()) {
      setPhase("login");
      return;
    }
    try {
      const sentAt = Date.now();
      const me = await clubApi.me();
      // Server time at the middle of the round trip: the card code follows it.
      setOffsetMs(new Date(me.serverTime).getTime() - (sentAt + Date.now()) / 2);
      setProfile(me);
      setError(null);
      setPhase("in");
      // The phone that allowed notifications is confirmed to the server (never awaited).
      void syncPush();
    } catch (err) {
      if (err instanceof ClubApiError && err.status === 401) {
        clubToken.set(null);
        setProfile(null);
        setError(err.message === "Войдите заново" ? null : err.message);
        setPhase("login");
      } else {
        setError(err instanceof ClubApiError ? err.message : "Не удалось загрузить карту");
        setPhase((p) => (p === "loading" ? "in" : p));
      }
    }
  }, []);

  useEffect(() => {
    // The page's script runs: the layout's watchdog leaves it alone.
    (window as unknown as { __aaBooted?: boolean }).__aaBooted = true;
    clubApi.info().then(setInfo).catch(() => setInfo(null));
    setBlocked(storageBlocked());
    // Not for someone already half-way through a sign-in started in this browser.
    if (!pendingLogin.get()) setGate(installEnv());
    void load();
    // A tapped notification opens the chat: on a cold start by the address,
    // in an open app by a message from the service worker.
    const wantsChat = (url: string) => new URL(url, window.location.href).searchParams.get("tab") === "chat";
    if (wantsChat(window.location.href)) {
      setTab("chat");
      window.history.replaceState(null, "", window.location.pathname);
    }
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "aa-open" && typeof e.data.url === "string" && wantsChat(e.data.url)) setTab("chat");
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, [load]);

  const chatRead = useCallback(() => setProfile((p) => (p && p.chatUnread ? { ...p, chatUnread: 0 } : p)), []);

  // Fresh balance after a purchase: on return to the app and once a minute.
  useEffect(() => {
    if (phase !== "in") return;
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    const id = window.setInterval(() => document.visibilityState === "visible" && void load(), REFRESH_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(id);
    };
  }, [phase, load]);

  if (phase === "loading") {
    return (
      <div className="aa-splash">
        <img src="/site/app/logo.png" alt="Ar Amir" />
      </div>
    );
  }
  const blockedNote = blocked ? (
    <div className="aa-frame no-tabs" style={{ minHeight: 0, paddingBottom: 0 }}>
      <div className="aa-error">Браузер не даёт сайту сохранять данные — вход не запомнится. Разрешите файлы cookie в настройках браузера.</div>
    </div>
  ) : null;
  if (phase === "login" && gate) {
    return (
      <>
        {blockedNote}
        <InstallGate env={gate} onDone={() => setGate(null)} />
      </>
    );
  }
  if (phase === "login") {
    return (
      <>
        {blockedNote}
        {error && (
          <div className="aa-frame no-tabs" style={{ minHeight: 0, paddingBottom: 0 }}>
            <div className="aa-error">{error}</div>
          </div>
        )}
        <Login info={info} onSignedIn={() => void load()} />
      </>
    );
  }
  if (!profile) {
    return (
      <main className="aa-frame no-tabs">
        <div className="aa-error">{error ?? "Не удалось загрузить карту"}</div>
        <button type="button" className="aa-btn primary" onClick={() => void load()}>
          Повторить
        </button>
      </main>
    );
  }

  return (
    <>
      <main className="aa-frame aa-fade" key={tab}>
        <header className="aa-top">
          <img src="/site/app/logo.png" alt="" />
          <span className="brand">Ar Amir</span>
          <span className="hello">
            {greeting()}
            {profile.name ? (
              <>
                ,<br />
                <b style={{ color: "var(--aa-ink)" }}>{profile.name}</b>
              </>
            ) : null}
          </span>
        </header>
        {error && <div className="aa-error">{error}</div>}
        {tab === "card" && <CardTab profile={profile} offsetMs={offsetMs} />}
        {tab === "history" && <HistoryTab items={profile.history} />}
        {tab === "chat" && <ChatTab onRead={chatRead} />}
        {tab === "profile" && (
          <ProfileTab
            profile={profile}
            onRenamed={(name) => setProfile({ ...profile, name })}
            onBirthday={(birthday) => setProfile({ ...profile, birthday })}
            onLogout={async () => {
              // Signed out = no more notices on this phone.
              await disablePush().catch(() => undefined);
              await clubApi.logout().catch(() => undefined);
              clubToken.set(null);
              setProfile(null);
              setTab("card");
              setPhase("login");
            }}
          />
        )}
      </main>
      <nav className="aa-tabs" aria-label="Разделы">
        {(
          [
            ["card", "Карта", CreditCard],
            ["history", "История", Receipt],
            ["chat", "Чат", MessageCircle],
            ["profile", "Профиль", User],
          ] as const
        ).map(([key, label, Icon]) => (
          <button key={key} type="button" className={`aa-tab${tab === key ? " on" : ""}`} onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined}>
            <span className="aa-tab-ic">
              <Icon size={20} strokeWidth={1.9} />
              {key === "chat" && tab !== "chat" && profile.chatUnread > 0 && <i className="aa-tab-dot">{profile.chatUnread > 9 ? "9+" : profile.chatUnread}</i>}
            </span>
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}

// ── Карта ────────────────────────────────────────────────────────────────

function CardTab({ profile, offsetMs }: { profile: ClubProfileDto; offsetMs: number }) {
  const code = useCardCode(profile.card.secret, profile.phone, offsetMs);
  const [color] = useCardColor();
  const p = profile.programme;
  const last4 = profile.phone.replace(/\D/g, "").slice(-4);

  return (
    <>
      <section className="aa-card" aria-label="Бонусная карта" style={cardStyle(color)}>
        <WheatArt />
        <div className="row">
          <span className="mark">Ar Amir</span>
          <span className="kind">{profile.tier ? `${LOYALTY_TIER_LABELS_RU[profile.tier.tier]} · ${fmtPoints(profile.tier.percent)}%` : "Бонусная карта"}</span>
        </div>
        <div className="balance">
          <strong>{fmtPoints(profile.balance)}</strong>
          <span>{bonusWord(profile.balance)}</span>
        </div>
        <div className="foot">
          <b>{profile.name ?? "Гость пекарни"}</b>
          <span>
            •• {last4.slice(0, 2)} {last4.slice(2)}
          </span>
        </div>
      </section>

      {(profile.pending || profile.expiring) && (
        <div className="aa-chips">
          {profile.pending && (
            <div className="aa-chip">
              <Sparkles size={18} />
              <span>
                <b>+{fmtPoints(profile.pending.points)}</b> {bonusWord(profile.pending.points)} станут доступны {fmtDay(profile.pending.from)}
              </span>
            </div>
          )}
          {profile.expiring && (
            <div className="aa-chip warn">
              <Hourglass size={18} />
              <span>
                {fmtPoints(profile.expiring.points)} {bonusWord(profile.expiring.points)} сгорят {fmtDay(profile.expiring.at)}
              </span>
            </div>
          )}
        </div>
      )}

      {profile.tier && <LevelPanel tier={profile.tier} />}

      <PushPanel prompt />

      <section className="aa-panel aa-qr" aria-label="QR-код для кассы">
        <span className="aa-eyebrow">Покажите кассиру</span>
        <div className="box">{code ? <QRCodeSVG value={code.payload} size={208} level="M" marginSize={0} /> : <div style={{ width: 208, height: 208 }} />}</div>
        <div className="code">{code ? `${code.code.slice(0, 3)} ${code.code.slice(3)}` : "··· ···"}</div>
        {code && (
          <span className="timer">
            <Ring left={code.left} /> Код обновится через {code.left} с
          </span>
        )}
        <span className="aa-muted" style={{ fontSize: 13 }}>
          Или назовите номер телефона
        </span>
      </section>

      <section className="aa-facts" aria-label="Правила программы">
        <div className="aa-fact">
          <strong>{fmtPoints(profile.tier?.percent ?? p.earnPercent)}%</strong>
          <span>бонусами с каждой покупки</span>
        </div>
        <div className="aa-fact">
          <strong>{fmtPoints(profile.redeem?.percent ?? p.maxRedeemPercent)}%</strong>
          <span>чека можно оплатить бонусами</span>
        </div>
        <div className="aa-fact">
          <strong>{p.pointsLifetimeMonths} мес.</strong>
          <span>живут бонусы за покупки</span>
        </div>
      </section>
      <p className="aa-muted" style={{ textAlign: "center", fontSize: 12.5, margin: 0 }}>
        1 бонус = 1 ₸. Тратить можно только в пекарнях Ar Amir.
      </p>

      <InstallHint />
    </>
  );
}

// The member's level and the way to the next one.
function LevelPanel({ tier }: { tier: LoyaltyTierDto }) {
  const next = tier.next;
  const share = next ? Math.max(0.03, Math.min(1, tier.spend / next.threshold)) : 1;
  return (
    <section className="aa-panel aa-level" aria-label="Уровень">
      <div className="head">
        <span className="aa-eyebrow">Ваш уровень</span>
        <b>
          {LOYALTY_TIER_LABELS_RU[tier.tier]} · {fmtPoints(tier.percent)}%
        </b>
      </div>
      <div className="bar" role="presentation">
        <i style={{ width: `${share * 100}%` }} />
      </div>
      <p>
        {next ? (
          <>
            До уровня «{LOYALTY_TIER_LABELS_RU[next.tier]}» ({fmtPoints(next.percent)}%) осталось <b>{fmtMoney(Math.ceil(next.remaining))}</b>
          </>
        ) : (
          "Это высший уровень"
        )}
      </p>
      {tier.heldUntil && <p className="note">Уровень сохраняется до {fmtDay(tier.heldUntil)}</p>}
      <p className="note">Считаются покупки за последние {tier.windowDays} дней</p>
    </section>
  );
}

// Notifications of the app. `prompt` = the one-time offer on the card screen
// (shown only while they are off and can be switched on); without it, the
// section in «Профиль» with the current state.
function PushPanel({ prompt = false }: { prompt?: boolean }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    void pushState().then(setState);
    try {
      setHidden(storageGet(PUSH_PROMPT_KEY) === "1");
    } catch {
      setHidden(false);
    }
  }, []);

  const run = async (action: () => Promise<PushState>) => {
    setBusy(true);
    setError(null);
    try {
      setState(await action());
    } catch (err) {
      setError(err instanceof ClubApiError ? err.message : "Не получилось включить уведомления. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  if (!state || state === "unsupported") return null;

  if (prompt) {
    if (state !== "off" || hidden) return null;
    return (
      <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
          <Bell size={20} style={{ color: "var(--aa-wheat)", flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1, fontSize: 14 }}>
            <b>Включите уведомления.</b> Сообщим о начисленных бонусах, подарках и новом уровне.
          </div>
          <button
            type="button"
            aria-label="Скрыть"
            style={{ border: 0, background: "none", padding: 2, color: "var(--aa-muted)" }}
            onClick={() => {
              try {
                storageSet(PUSH_PROMPT_KEY, "1");
              } catch {
                // the offer just comes back next time
              }
              setHidden(true);
            }}
          >
            <X size={18} />
          </button>
        </div>
        {error && <div className="aa-error">{error}</div>}
        <button type="button" className="aa-btn primary" disabled={busy} onClick={() => run(enablePush)}>
          {busy ? "Секунду…" : "Включить уведомления"}
        </button>
      </section>
    );
  }

  return (
    <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--aa-ink2)" }}>Уведомления</span>
        <span style={{ fontSize: 13, color: state === "on" ? "var(--aa-plus)" : "var(--aa-muted)" }}>
          {state === "on" ? "Включены" : state === "blocked" ? "Запрещены" : "Выключены"}
        </span>
      </div>
      {state === "needs-install" && (
        <p style={{ margin: 0, fontSize: 14 }}>Чтобы получать уведомления, добавьте приложение на экран «Домой»: «Поделиться» внизу Safari, затем «На экран “Домой”».</p>
      )}
      {state === "blocked" && <p style={{ margin: 0, fontSize: 14 }}>Уведомления запрещены в настройках телефона. Разрешите их для Ar Amir — и вернитесь сюда.</p>}
      {state === "off" && <p style={{ margin: 0, fontSize: 14 }}>Включите, чтобы не пропустить начисленные бонусы, подарки и сгорание баллов.</p>}
      {error && <div className="aa-error">{error}</div>}
      {state === "off" && (
        <button type="button" className="aa-btn primary" disabled={busy} onClick={() => run(enablePush)}>
          {busy ? "Секунду…" : "Включить уведомления"}
        </button>
      )}
      {/* No «Выключить» here (owner, 25.11.2026: keep them on); the phone's own settings still turn them off. */}
      {state === "on" && <p style={{ margin: 0, fontSize: 14 }}>Сообщим о начисленных бонусах, подарках и сгорании баллов.</p>}
    </section>
  );
}

function Ring({ left }: { left: number }) {
  const r = 6;
  const c = 2 * Math.PI * r;
  return (
    <svg className="aa-ring" viewBox="0 0 16 16" aria-hidden="true">
      <circle className="track" cx="8" cy="8" r={r} />
      <circle className="fill" cx="8" cy="8" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - left / CARD_CODE_STEP_SECONDS)} />
    </svg>
  );
}

// A stylised ear of wheat, drawn faintly on the card.
function WheatArt() {
  const grains = Array.from({ length: 7 }, (_, i) => i);
  return (
    <svg className="wheat" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M60 196 C 90 150, 120 100, 150 18" />
        {grains.map((i) => {
          const t = 0.18 + i * 0.1;
          const x = 60 + (150 - 60) * t + 2;
          const y = 196 - (196 - 18) * t;
          return (
            <g key={i}>
              <ellipse cx={x - 14} cy={y - 4} rx="7" ry="15" transform={`rotate(-38 ${x - 14} ${y - 4})`} fill="currentColor" fillOpacity="0.35" />
              <ellipse cx={x + 12} cy={y - 10} rx="7" ry="15" transform={`rotate(42 ${x + 12} ${y - 10})`} fill="currentColor" fillOpacity="0.35" />
            </g>
          );
        })}
        <ellipse cx="152" cy="10" rx="6" ry="13" fill="currentColor" fillOpacity="0.35" />
      </g>
    </svg>
  );
}

// «Add to home screen»: iPhone has no prompt of its own, so it is explained once.
function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
      setShow(ios && !standalone && storageGet(HINT_KEY) !== "1");
    } catch {
      setShow(false);
    }
  }, []);
  if (!show) return null;
  return (
    <section className="aa-panel" style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <Share size={20} style={{ color: "var(--aa-wheat)", flexShrink: 0, marginTop: 2 }} />
      <div style={{ flex: 1, fontSize: 14 }}>
        <b>Карта всегда под рукой.</b> Нажмите «Поделиться» внизу Safari, затем «На экран “Домой”».
      </div>
      <button
        type="button"
        aria-label="Скрыть"
        style={{ border: 0, background: "none", padding: 2, color: "var(--aa-muted)" }}
        onClick={() => {
          try {
            storageSet(HINT_KEY, "1");
          } catch {
            // the hint just comes back next time
          }
          setShow(false);
        }}
      >
        <X size={18} />
      </button>
    </section>
  );
}

// ── История ──────────────────────────────────────────────────────────────

function HistoryTab({ items }: { items: ClubHistoryItemDto[] }) {
  const groups = useMemo(() => {
    const out: { month: string; items: ClubHistoryItemDto[] }[] = [];
    for (const item of items) {
      const month = fmtMonth(item.at);
      if (out[out.length - 1]?.month !== month) out.push({ month, items: [] });
      out[out.length - 1].items.push(item);
    }
    return out;
  }, [items]);

  return (
    <>
      <h1 className="aa-h2">История</h1>
      {groups.length === 0 ? (
        <div className="aa-panel aa-empty">Здесь появятся ваши покупки и бонусы.</div>
      ) : (
        groups.map((g) => (
          <section key={g.month}>
            <div className="aa-month">{g.month}</div>
            <div className="aa-list">
              {g.items.map((item) => (
                <HistoryRow key={`${item.kind}:${item.id}`} item={item} />
              ))}
            </div>
          </section>
        ))
      )}
    </>
  );
}

function HistoryRow({ item }: { item: ClubHistoryItemDto }) {
  const Icon = item.kind === "PURCHASE" ? Wheat : item.kind === "RETURN" ? RotateCcw : item.kind === "BONUS" ? Gift : item.kind === "EXPIRED" ? Hourglass : Sparkles;
  const tone = item.kind === "EXPIRED" || item.kind === "RETURN" ? "minus" : item.kind === "BONUS" ? "plus" : "";
  return (
    <div className="aa-item">
      <span className={`ic ${tone}`}>
        <Icon size={18} strokeWidth={1.9} />
      </span>
      <div className="main">
        <span className="title">{item.title}</span>
        <span className="meta">
          {fmtDayTime(item.at)}
          {item.place ? ` · ${item.place}` : ""}
        </span>
      </div>
      <div className="nums">
        {item.amount !== null && <span className="money">{fmtMoney(item.amount)}</span>}
        {item.points !== null && item.points !== 0 && (
          <span className={`pts ${item.points > 0 ? "up" : "down"}`}>
            {item.points > 0 ? "+" : "−"}
            {fmtPoints(Math.abs(item.points))} {bonusWord(item.points)}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Профиль ──────────────────────────────────────────────────────────────

const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

// The customer's own birthday: entered once; after that only the bakery corrects it (through the chat).
function BirthdayPanel({ birthday, onSaved }: { birthday: ClubBirthdayDto | null; onSaved: (b: ClubBirthdayDto) => void }) {
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (birthday) {
    return (
      <section className="aa-panel" style={{ paddingTop: 4, paddingBottom: 4 }}>
        <div className="aa-row">
          <span className="k">День рождения</span>
          <span className="v">
            {birthday.day} {MONTHS_GEN[birthday.month - 1]}
            {birthday.year ? ` ${birthday.year}` : ""}
          </span>
        </div>
      </section>
    );
  }
  const ready = day !== "" && month !== "";
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await clubApi.setBirthday({ day: Number(day), month: Number(month), year: year ? Number(year) : null }));
    } catch (err) {
      setError(err instanceof ClubApiError ? err.message : "Не получилось сохранить");
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  };
  const thisYear = new Date().getFullYear();
  return (
    <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: "var(--aa-ink2)" }}>День рождения</span>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr 1.2fr", gap: 8 }}>
        <select className="aa-input" value={day} onChange={(e) => { setDay(e.target.value); setConfirming(false); }} aria-label="День">
          <option value="">День</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select className="aa-input" value={month} onChange={(e) => { setMonth(e.target.value); setConfirming(false); }} aria-label="Месяц">
          <option value="">Месяц</option>
          {MONTHS_GEN.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select className="aa-input" value={year} onChange={(e) => { setYear(e.target.value); setConfirming(false); }} aria-label="Год">
          <option value="">Год</option>
          {Array.from({ length: 100 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      {error && <div className="aa-error">{error}</div>}
      {confirming ? (
        <>
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--aa-ink2)" }}>
            {day} {MONTHS_GEN[Number(month) - 1]}{year ? ` ${year}` : ""} — всё верно?
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="aa-btn ghost" style={{ flex: 1 }} onClick={() => setConfirming(false)} disabled={saving}>
              Исправить
            </button>
            <button type="button" className="aa-btn primary" style={{ flex: 1 }} onClick={save} disabled={saving}>
              {saving ? "Сохраняем…" : "Да, верно"}
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="aa-btn primary" disabled={!ready} onClick={() => setConfirming(true)}>
          Сохранить
        </button>
      )}
    </section>
  );
}

function ProfileTab({
  profile,
  onRenamed,
  onBirthday,
  onLogout,
}: {
  profile: ClubProfileDto;
  onRenamed: (name: string | null) => void;
  onBirthday: (b: ClubBirthdayDto) => void;
  onLogout: () => Promise<void>;
}) {
  const [name, setName] = useState(profile.name ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = name.trim() !== (profile.name ?? "");
  const [color, setColor] = useCardColor();

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await clubApi.rename(name);
      onRenamed(res.name);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ClubApiError ? err.message : "Не получилось сохранить");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <h1 className="aa-h2">Профиль</h1>
      <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="aa-field">
          <label htmlFor="aa-rename">Как к вам обращаться</label>
          <input
            id="aa-rename"
            className="aa-input"
            value={name}
            maxLength={60}
            placeholder="Имя"
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
        </div>
        {error && <div className="aa-error">{error}</div>}
        <button type="button" className="aa-btn primary" disabled={!changed || saving} onClick={save}>
          {saved && !changed ? "Сохранено" : saving ? "Сохраняем…" : "Сохранить"}
        </button>
      </section>
      <BirthdayPanel birthday={profile.birthday} onSaved={onBirthday} />
      <PushPanel />
      <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--aa-ink2)" }}>Цвет карты</span>
        <div className="aa-swatches" role="radiogroup" aria-label="Цвет карты">
          {(Object.keys(CARD_COLORS) as CardColor[]).map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={color === key}
              className={`aa-swatch${color === key ? " on" : ""}`}
              onClick={() => setColor(key)}
            >
              <span style={{ background: CARD_COLORS[key].vars["--c-bg"] }} />
              {CARD_COLORS[key].label}
            </button>
          ))}
        </div>
      </section>
      <section className="aa-panel" style={{ paddingTop: 4, paddingBottom: 4 }}>
        <div className="aa-row">
          <span className="k">Телефон</span>
          <span className="v">{prettyPhone(profile.phone)}</span>
        </div>
        <div className="aa-row">
          <span className="k">С нами с</span>
          <span className="v">{fmtDay(profile.memberSince)}</span>
        </div>
        <div className="aa-row">
          <span className="k">Покупок</span>
          <span className="v">{profile.visits}</span>
        </div>
      </section>
      <button type="button" className="aa-btn ghost" onClick={() => void onLogout()}>
        <LogOut size={18} /> Выйти
      </button>
      <p className="aa-muted" style={{ textAlign: "center", fontSize: 12.5, margin: 0 }}>
        <a href={privacyHref()} target="_blank" rel="noreferrer">
          Политика конфиденциальности
        </a>
      </p>
    </>
  );
}
