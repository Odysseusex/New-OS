"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, ImageIcon, MessageCircle } from "lucide-react";
import {
  CrmContactChannel,
  CrmContactOutcome,
  CrmContactReason,
  LOYALTY_ADMIN_ROLES,
  MAILING_DEFAULT_POINTS_TEXT,
  MAILING_DEFAULT_TEXT,
  MAILING_CONTACT_NOTE,
  MAILING_FROM_HOUR,
  MAILING_PAGE,
  MAILING_PICTURES,
  MAILING_POINTS_FROM,
  MAILING_TEXT_MAX,
  MAILING_TO_HOUR,
  mailingText,
  type MailingDto,
  type MailingOverviewDto,
  type MailingPersonDto,
} from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Avatar, CrmModal, ErrorBox, fmtPhone, fmtWhen, PageHeader, plural, Skeleton, Tag, whatsappLink } from "@/components/crm/ui";

const POLL_MS = 15_000;
const num = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const clients = (n: number) => `${num.format(n)} ${plural(n, "клиент", "клиента", "клиентов")}`;
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

export default function CrmMailingPage() {
  const { user } = useAuth();
  const canSend = !!user && LOYALTY_ADMIN_ROLES.includes(user.role);
  const [data, setData] = useState<MailingOverviewDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState(MAILING_DEFAULT_TEXT);
  const [pointsText, setPointsText] = useState(MAILING_DEFAULT_POINTS_TEXT);
  const [phone, setPhone] = useState("");
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState<{ ok: boolean; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [stopping, setStopping] = useState(false);
  const picture = MAILING_PICTURES[0].path;
  const texts = { picture, text, pointsText };

  const load = useCallback(() => {
    api.crm
      .mailing()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(message(e, "Не удалось загрузить")));
  }, []);
  useEffect(() => load(), [load]);
  const sending = data?.latest?.status === "SENDING";
  // Once sent, whoever writes by hand uses the owner's own wording, not the draft.
  const latestId = data?.latest?.id;
  useEffect(() => {
    if (!data?.latest) return;
    setText(data.latest.text);
    setPointsText(data.latest.pointsText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestId]);
  useEffect(() => {
    if (!sending) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => window.clearInterval(id);
  }, [sending, load]);

  const test = async () => {
    setTesting(true);
    setTested(null);
    try {
      const r = await api.crm.mailingTest({ ...texts, phone });
      setTested({ ok: true, text: `Отправлено${r.name ? `: ${r.name}` : ""} · ${r.state === "TELEGRAM" ? "в Telegram" : "в приложение"}` });
    } catch (e) {
      setTested({ ok: false, text: message(e, "Не удалось отправить") });
    }
    setTesting(false);
  };
  const stop = async () => {
    setStopping(true);
    try {
      await api.crm.mailingStop();
    } catch (e) {
      setError(message(e, "Не удалось остановить"));
    }
    setStopping(false);
    load();
  };

  const byHand = data?.byHand ?? [];

  return (
    <div className="crm-wrap">
      <PageHeader icon={<ImageIcon size={30} strokeWidth={1.6} />} tone="green" title="Открытка всем" />
      {error && <ErrorBox message={error} onRetry={load} />}

      {data?.latest && <Progress mailing={data.latest} canStop={canSend} stopping={stopping} onStop={stop} />}

      <section className="crm-metrics ml-metrics" aria-label="Кому">
        {[
          { label: "Напишет программа", value: data?.reachable },
          { label: `Из них от ${num.format(MAILING_POINTS_FROM)} бонусов`, value: data?.withPoints },
          { label: "Написать в WhatsApp", value: data && byHand.length },
          { label: "Не давали согласия", value: data?.noConsent },
        ].map((m) => (
          <div key={m.label} className="crm-metric">
            <span className="tx2" style={{ fontWeight: 500, fontSize: 13.5 }}>{m.label}</span>
            {m.value == null ? <Skeleton height={28} style={{ width: 70 }} /> : <span className="num" style={{ fontSize: 24, fontWeight: 700 }}>{num.format(m.value)}</span>}
          </div>
        ))}
      </section>

      <section className="ml-grid">
        <div className="crm-panel ml-card">
          <img src={picture} alt={MAILING_PICTURES[0].label} />
          <p>{mailingText(text, { name: "Динара", points: 0 })}</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <Field label="Текст" value={text} onChange={setText} disabled={!canSend || sending} />
          <Field label={`Текст, если от ${num.format(MAILING_POINTS_FROM)} бонусов`} value={pointsText} onChange={setPointsText} disabled={!canSend || sending} />
          {canSend && (
            <>
              <form
                style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void test();
                }}
              >
                <input className="crm-input" style={{ flex: "1 1 180px" }} inputMode="tel" placeholder="Номер для пробы: 8 7…" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="Номер для пробы" />
                <button type="submit" className="crm-btn" style={{ height: 36 }} disabled={testing || !phone.trim()}>
                  {testing ? "Отправляю…" : "Отправить пробное"}
                </button>
              </form>
              {tested && (tested.ok ? <Tag tone="green">{tested.text}</Tag> : <div className="crm-error">{tested.text}</div>)}
              <button type="button" className="crm-btn primary" style={{ height: 42, fontSize: 15 }} disabled={!data || sending || data.reachable === 0} onClick={() => setAsking(true)}>
                {sending ? "Отправляется…" : `Отправить${data ? ` · ${clients(data.reachable)}` : ""}`}
              </button>
            </>
          )}
        </div>
      </section>

      {data && byHand.length > 0 && <ByHand people={byHand} textFor={(p) => `${mailingText(p.points >= MAILING_POINTS_FROM ? pointsText : text, p)}\n\n${MAILING_PAGE}`} picture={picture} />}

      {asking && data && <SendDialog data={data} texts={texts} onClose={() => setAsking(false)} onDone={() => { setAsking(false); load(); }} />}
      <style>{`
        .crm .ml-metrics { grid-template-columns: repeat(4, 1fr); }
        .crm .ml-grid { display: grid; grid-template-columns: minmax(0, 340px) minmax(0, 1fr); gap: 20px; align-items: start; }
        .crm .ml-card { overflow: hidden; }
        .crm .ml-card img { display: block; width: 100%; aspect-ratio: 4 / 5; object-fit: cover; }
        .crm .ml-card p { margin: 0; padding: 14px 16px 18px; white-space: pre-line; font-size: 14.5px; line-height: 1.5; }
        @media (max-width: 820px) { .crm .ml-metrics { grid-template-columns: 1fr 1fr; } .crm .ml-grid { grid-template-columns: minmax(0, 1fr); } }
      `}</style>
    </div>
  );
}

function Field({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled: boolean }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span className="tx2" style={{ fontWeight: 500, fontSize: 13.5 }}>{label}</span>
      <textarea className="crm-textarea" rows={8} maxLength={MAILING_TEXT_MAX} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Progress({ mailing: m, canStop, stopping, onStop }: { mailing: MailingDto; canStop: boolean; stopping: boolean; onStop: () => void }) {
  const done = m.total - m.states.WAITING;
  const parts = [
    { label: "Telegram", value: m.states.TELEGRAM },
    { label: "приложение", value: m.states.APP + m.states.CHAT },
    { label: "не дошло", value: m.states.NONE },
  ].filter((p) => p.value > 0);
  return (
    <section className="crm-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }} aria-label="Отправка">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Tag tone={m.status === "DONE" ? "green" : m.status === "SENDING" ? "blue" : "gray"}>{m.status === "DONE" ? "Отправлено" : m.status === "SENDING" ? "Отправляется" : "Остановлено"}</Tag>
          <b className="num">{num.format(done)} из {num.format(m.total)}</b>
          <span className="muted" style={{ fontSize: 13.5 }}>{fmtWhen(m.at)} · {m.byName}</span>
        </span>
        {m.status === "SENDING" && canStop && (
          <button type="button" className="crm-btn" onClick={onStop} disabled={stopping}>Остановить</button>
        )}
      </div>
      <div style={{ height: 8, borderRadius: 4, background: "var(--line)", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${m.total ? (done / m.total) * 100 : 0}%`, background: "var(--acc)", transition: "width .4s" }} />
      </div>
      {parts.length > 0 && <span className="tx2 num" style={{ fontSize: 13.5 }}>{parts.map((p) => `${p.label}: ${num.format(p.value)}`).join(" · ")}</span>}
    </section>
  );
}

const OPEN_KEY = "crm_mailing_open";
const openChat = (p: MailingPersonDto, text: string) => window.open(whatsappLink(p.phone, text), "_blank", "noopener");

// The customers the program cannot reach, one after another: a chat opens with the text
// typed in and the card drawn above it; «Отправил, дальше» notes this one and opens the next.
function ByHand({ people, textFor, picture }: { people: MailingPersonDto[]; textFor: (p: MailingPersonDto) => string; picture: string }) {
  // On top of what the server knows: a press must not wait for the whole list to reload.
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [list, setList] = useState(false);
  // The phone may drop the page while WhatsApp is on the screen: whose chat was open is remembered.
  useEffect(() => {
    try {
      setOpenId(localStorage.getItem(OPEN_KEY));
    } catch {}
  }, []);
  const remember = (id: string | null) => {
    setOpenId(id);
    try {
      if (id) localStorage.setItem(OPEN_KEY, id);
      else localStorage.removeItem(OPEN_KEY);
    } catch {}
  };

  const isSent = (p: MailingPersonDto) => p.written || sent.has(p.memberId);
  const left = people.filter((p) => !isSent(p));
  const queue = left.filter((p) => !skipped.has(p.memberId));
  const opened = queue.find((p) => p.memberId === openId) ?? null;
  const current = opened ?? queue[0] ?? null;

  const open = (p: MailingPersonDto) => {
    setError(null);
    remember(p.memberId);
    openChat(p, textFor(p));
  };
  const mark = (p: MailingPersonDto) => {
    setSent((prev) => new Set(prev).add(p.memberId));
    api.crm
      .recordContact({ memberId: p.memberId, channel: CrmContactChannel.WHATSAPP, outcome: CrmContactOutcome.SENT, reason: CrmContactReason.OTHER, note: MAILING_CONTACT_NOTE })
      .catch((e) => {
        setSent((prev) => new Set(Array.from(prev).filter((id) => id !== p.memberId)));
        setError(`${p.name ?? fmtPhone(p.phone)}: отметка не сохранилась. ${message(e, "Нажмите ещё раз")}`);
      });
  };
  const next = (p: MailingPersonDto, done: boolean) => {
    if (done) mark(p);
    else setSkipped((prev) => new Set(prev).add(p.memberId));
    const after = queue.find((q) => q.memberId !== p.memberId);
    if (after && done) open(after);
    else remember(null);
  };

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "space-between" }}>
        <h2 style={{ fontSize: 18, fontWeight: 650, margin: 0 }}>Написать в WhatsApp</h2>
        <a className="crm-btn" href={picture} download="ar-amir-new-year.jpg">
          <Download size={15} /> Скачать открытку
        </a>
      </div>
      <section className="crm-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }} aria-label="Написать в WhatsApp">
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span className="num"><b>{num.format(people.length - left.length)} из {num.format(people.length)}</b></span>
          <div style={{ height: 8, borderRadius: 4, background: "var(--line)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${((people.length - left.length) / people.length) * 100}%`, background: "var(--acc)", transition: "width .3s" }} />
          </div>
        </div>
        {error && <div className="crm-error">{error}</div>}
        {current ? (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Avatar name={current.name} size={40} />
              <span style={{ minWidth: 0 }}>
                <b style={{ display: "block", fontSize: 17 }}>{current.name ?? "Без имени"}</b>
                <span className="muted num">{fmtPhone(current.phone)}</span>
              </span>
            </div>
            {opened ? (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="crm-btn primary" style={{ height: 46, fontSize: 16, flex: "1 1 220px" }} onClick={() => next(opened, true)}>
                  {queue.length > 1 ? "Отправил, дальше" : "Отправил"}
                </button>
                <button type="button" className="crm-btn" style={{ height: 46 }} onClick={() => open(opened)}>Открыть ещё раз</button>
                <button type="button" className="crm-btn" style={{ height: 46 }} onClick={() => next(opened, false)}>Пропустить</button>
              </div>
            ) : (
              <button type="button" className="crm-btn primary" style={{ height: 46, fontSize: 16 }} onClick={() => open(current)}>
                <MessageCircle size={17} /> Открыть WhatsApp
              </button>
            )}
          </>
        ) : (
          <Tag tone="green">{skipped.size ? `Пропущено: ${skipped.size}` : "Всем написали"}</Tag>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="crm-btn sm" onClick={() => setList((v) => !v)}>{list ? "Скрыть список" : "Весь список"}</button>
          {left.length > queue.length && <button type="button" className="crm-btn sm" onClick={() => setSkipped(new Set())}>Вернуть пропущенных · {left.length - queue.length}</button>}
        </div>
      </section>
      {list && (
        <section className="crm-panel" style={{ overflow: "hidden" }} aria-label="Весь список">
          {people.map((p) => (
            <div key={p.memberId} className="crm-row" style={{ gap: 10, flexWrap: "wrap" }}>
              <Link href={`/crm/clients/${p.memberId}`} style={{ flex: "1 1 170px", display: "flex", alignItems: "center", gap: 10, minWidth: 0, color: "inherit" }}>
                <Avatar name={p.name} size={26} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontWeight: 500, display: "block" }}>{p.name ?? "Без имени"}</span>
                  <span className="muted num" style={{ fontSize: 13 }}>{fmtPhone(p.phone)}</span>
                </span>
              </Link>
              {isSent(p) ? (
                <Tag tone="green">Написали</Tag>
              ) : (
                <span style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="crm-btn sm" onClick={() => openChat(p, textFor(p))}><MessageCircle size={14} /> WhatsApp</button>
                  <button type="button" className="crm-btn sm" onClick={() => mark(p)}>Написали</button>
                </span>
              )}
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function SendDialog({ data, texts, onClose, onDone }: { data: MailingOverviewDto; texts: { picture: string; text: string; pointsText: string }; onClose: () => void; onDone: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.crm.mailingStart(texts);
      onDone();
    } catch (e) {
      setError(message(e, "Не удалось отправить"));
      setSaving(false);
    }
  };
  return (
    <CrmModal
      title="Отправить открытку?"
      onClose={onClose}
      width={440}
      footer={
        <>
          <button type="button" className="crm-btn ghost" onClick={onClose}>Отмена</button>
          <button type="button" className="crm-btn primary" onClick={send} disabled={saving}>{saving ? "Запускаю…" : "Отправить всем"}</button>
        </>
      }
    >
      {error && <div className="crm-error">{error}</div>}
      <span>
        Получат {clients(data.reachable)}, из них {num.format(data.withPoints)} увидят свою сумму бонусов. Отправка идёт с {MAILING_FROM_HOUR}:00 до {MAILING_TO_HOUR}:00.
      </span>
      <span>Отозвать отправленное нельзя.</span>
    </CrmModal>
  );
}
