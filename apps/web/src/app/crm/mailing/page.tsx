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
  MAILING_FROM_HOUR,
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

const POLL_MS = 5_000;
const SHOWN = 30;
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
  const [all, setAll] = useState(false);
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
  const left = byHand.filter((p) => !p.written).length;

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

      {data && byHand.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "space-between" }}>
            <h2 style={{ fontSize: 18, fontWeight: 650, margin: 0 }}>Написать в WhatsApp · осталось {left}</h2>
            <a className="crm-btn" href={picture} download="ar-amir-new-year.jpg">
              <Download size={15} /> Скачать открытку
            </a>
          </div>
          <section className="crm-panel" style={{ overflow: "hidden" }} aria-label="Написать в WhatsApp">
            {(all ? byHand : byHand.slice(0, SHOWN)).map((p) => (
              <HandRow key={p.memberId} person={p} text={mailingText(p.points >= MAILING_POINTS_FROM ? pointsText : text, p)} onWritten={load} />
            ))}
          </section>
          {!all && byHand.length > SHOWN && (
            <button type="button" className="crm-btn" style={{ alignSelf: "flex-start" }} onClick={() => setAll(true)}>
              Показать всех · {byHand.length}
            </button>
          )}
        </>
      )}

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

// One customer for a person to write to: the chat opens with the text typed in, the
// picture is attached by hand (a wa.me link cannot carry one).
function HandRow({ person: p, text, onWritten }: { person: MailingPersonDto; text: string; onWritten: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mark = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.crm.recordContact({ memberId: p.memberId, channel: CrmContactChannel.WHATSAPP, outcome: CrmContactOutcome.SENT, reason: CrmContactReason.OTHER, note: "Открытка" });
      onWritten();
    } catch (e) {
      setError(message(e, "Не сохранилось"));
    }
    setSaving(false);
  };
  return (
    <div className="crm-row" style={{ gap: 10, flexWrap: "wrap" }}>
      <Link href={`/crm/clients/${p.memberId}`} style={{ flex: "1 1 170px", display: "flex", alignItems: "center", gap: 10, minWidth: 0, color: "inherit" }}>
        <Avatar name={p.name} size={26} />
        <span style={{ minWidth: 0 }}>
          <span style={{ fontWeight: 500, display: "block" }}>{p.name ?? "Без имени"}</span>
          <span className="muted num" style={{ fontSize: 13 }}>{fmtPhone(p.phone)}</span>
        </span>
      </Link>
      {error && <span className="crm-error" style={{ padding: "2px 8px" }}>{error}</span>}
      {p.written ? (
        <Tag tone="green">Написали</Tag>
      ) : (
        <span style={{ display: "flex", gap: 6 }}>
          <a className="crm-btn sm" href={whatsappLink(p.phone, text)} target="_blank" rel="noreferrer"><MessageCircle size={14} /> WhatsApp</a>
          <button type="button" className="crm-btn sm" onClick={mark} disabled={saving}>Написали</button>
        </span>
      )}
    </div>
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
