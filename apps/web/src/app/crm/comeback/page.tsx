"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { COMEBACK_RULES, LOYALTY_ADMIN_ROLES, LOYALTY_COMEBACK_KIND_LABELS_RU, LOYALTY_COMEBACK_KINDS, LoyaltyComebackKind, type CrmComebackDto, type CrmComebackReach } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { serverNow } from "@/lib/server-clock";
import { useAuth } from "@/lib/auth-context";
import { agoDays, Avatar, CrmModal, ErrorBox, fmtMoney, fmtPhone, fmtWhen, PageHeader, plural, Skeleton, Tag, type Tone } from "@/components/crm/ui";

const TONES: Record<LoyaltyComebackKind, Tone> = {
  [LoyaltyComebackKind.GIFT]: "green",
  [LoyaltyComebackKind.POINTS]: "blue",
  [LoyaltyComebackKind.ONCE]: "orange",
};
const REACH: Record<CrmComebackReach, { label: string; tone: Tone }> = {
  READ: { label: "Прочитал", tone: "blue" },
  UNREAD: { label: "Не прочитал", tone: "gray" },
  TELEGRAM: { label: "В Telegram", tone: "gray" },
  NONE: { label: "Не доставлено", tone: "red" },
};
const SHOWN = 50;
const POLL_MS = 20_000;

// The server sends at half past every hour of the sending window (Almaty, UTC+5).
function nextSending(now: number): string {
  const local = new Date(now + 5 * 3_600_000);
  const hour = local.getUTCHours() + (local.getUTCMinutes() >= 30 ? 1 : 0);
  if (hour < COMEBACK_RULES.fromHour) return `сегодня в ${COMEBACK_RULES.fromHour}:30`;
  return hour < COMEBACK_RULES.toHour ? `в ${hour}:30` : `завтра в ${COMEBACK_RULES.fromHour}:30`;
}

function status(d: CrmComebackDto): string {
  if (!d.enabled) return "Выключено";
  const today = `Включено · сегодня ${d.sentToday} из ${COMEBACK_RULES.dailyLimit}`;
  if (d.waiting.length === 0) return today;
  return `${today} · следующая отправка ${d.sentToday >= COMEBACK_RULES.dailyLimit ? `завтра в ${COMEBACK_RULES.fromHour}:30` : nextSending(serverNow().getTime())}`;
}
const num = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const clients = (n: number) => `${num.format(n)} ${plural(n, "клиент", "клиента", "клиентов")}`;

export default function CrmComebackPage() {
  const { user } = useAuth();
  const canSwitch = !!user && LOYALTY_ADMIN_ROLES.includes(user.role);
  const [data, setData] = useState<CrmComebackDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"waiting" | "sent">("waiting");
  const [kind, setKind] = useState<LoyaltyComebackKind | null>(null);
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api.crm
      .comeback()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Не удалось загрузить"));
  }, []);
  useEffect(() => load(), [load]);
  // While messages are going out the figures move by themselves.
  const enabled = !!data?.enabled;
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    return () => window.clearInterval(id);
  }, [enabled, load]);

  const waiting = (data?.waiting ?? []).filter((w) => !kind || w.kind === kind);
  const sent = (data?.sent ?? []).filter((s) => !kind || s.kind === kind);
  const shown = all ? waiting : waiting.slice(0, SHOWN);

  return (
    <div className="crm-wrap">
      <PageHeader icon={<Undo2 size={30} strokeWidth={1.6} />} tone="yellow" title="Возврат клиентов" subtitle={data ? status(data) : undefined}>
        {data && canSwitch && (
          <button type="button" className={`crm-btn${data.enabled ? "" : " primary"}`} onClick={() => setAsking(true)}>
            {data.enabled ? "Выключить" : "Включить отправку"}
          </button>
        )}
      </PageHeader>
      {error && <ErrorBox message={error} onRetry={load} />}

      <section className="crm-metrics cb-metrics" aria-label="Показатели">
        {[
          { label: "Ждут сообщения", value: data ? num.format(data.waiting.length) : null },
          { label: "Прочитали в приложении", value: data?.reach ? `${data.reach.READ} из ${data.reach.READ + data.reach.UNREAD}` : null },
          { label: "Ушло в Telegram", value: data?.reach ? num.format(data.reach.TELEGRAM) : null },
          { label: `Вернулись за ${COMEBACK_RULES.returnDays} дн.`, value: data ? `${data.stats.returned} из ${data.stats.sent}` : null },
          { label: "Выручка от вернувшихся", value: data ? fmtMoney(data.stats.revenue) : null },
          { label: "Подарено бонусов", value: data ? num.format(data.stats.giftPoints) : null },
        ].map((m) => (
          <div key={m.label} className="crm-metric">
            <span className="tx2" style={{ fontWeight: 500, fontSize: 13.5 }}>{m.label}</span>
            {m.value === null ? <Skeleton height={28} style={{ width: 70 }} /> : <span className="num" style={{ fontSize: 24, fontWeight: 700 }}>{m.value}</span>}
          </div>
        ))}
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14 }} aria-label="Тексты">
        {LOYALTY_COMEBACK_KINDS.map((k) => (
          <div key={k} className="crm-panel" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between" }}>
              <Tag tone={TONES[k]}>{LOYALTY_COMEBACK_KIND_LABELS_RU[k]}</Tag>
              {data && <span className="muted num" style={{ fontSize: 13.5 }}>{clients(data.totals[k])}</span>}
            </div>
            {data ? <p style={{ whiteSpace: "pre-line", fontSize: 14, lineHeight: 1.5, margin: 0 }}>{data.samples[k]}</p> : <Skeleton height={150} />}
          </div>
        ))}
      </section>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button type="button" className={`crm-choice${tab === "waiting" ? " on" : ""}`} onClick={() => setTab("waiting")}>
          Ждут {data && <span className="muted num">{data.waiting.length}</span>}
        </button>
        <button type="button" className={`crm-choice${tab === "sent" ? " on" : ""}`} onClick={() => setTab("sent")}>
          Отправлено {data && <span className="muted num">{data.stats.sent}</span>}
        </button>
        <span style={{ width: 10 }} />
        {LOYALTY_COMEBACK_KINDS.map((k) => (
          <button key={k} type="button" className={`crm-choice${kind === k ? " on" : ""}`} onClick={() => setKind(kind === k ? null : k)}>
            {LOYALTY_COMEBACK_KIND_LABELS_RU[k]}
          </button>
        ))}
      </div>

      <section className="crm-panel" style={{ overflow: "hidden" }} aria-label="Список">
        {!data && !error && [0, 1, 2, 3].map((i) => <Skeleton key={i} height={44} style={{ margin: "6px 12px" }} />)}
        {data && (tab === "waiting" ? waiting : sent).length === 0 && <div className="crm-row muted">Никого нет</div>}
        {tab === "waiting" &&
          shown.map((w) => (
            <Link key={w.memberId} href={`/crm/clients/${w.memberId}`} className="crm-row clickable">
              <Person name={w.name} phone={w.phone} kind={w.kind} />
              <span className="muted num cb-wide" style={{ width: 90, textAlign: "right", fontSize: 13.5 }}>
                {w.visits} {plural(w.visits, "визит", "визита", "визитов")}
              </span>
              <span className="num" style={{ width: 96, textAlign: "right", fontSize: 13.5 }}>
                {num.format(Math.floor(w.points))} {plural(Math.floor(w.points), "бонус", "бонуса", "бонусов")}
              </span>
              <span className="tx2" style={{ width: 96, textAlign: "right", fontSize: 13.5 }}>{agoDays(w.daysSinceLastVisit)}</span>
            </Link>
          ))}
        {tab === "sent" &&
          sent.map((s) => (
            <Link key={s.id} href={`/crm/clients/${s.memberId}`} className="crm-row clickable">
              <Person name={s.name} phone={s.phone} kind={s.kind} />
              <span className="tx2 cb-wide" style={{ width: 120, textAlign: "right", fontSize: 13.5 }}>{fmtWhen(s.sentAt)}</span>
              <span className={s.returnedAt ? "cb-wide" : undefined} style={{ width: 128, textAlign: "right" }}>{s.reach && <Tag tone={REACH[s.reach].tone}>{REACH[s.reach].label}</Tag>}</span>
              <span className={s.returnedAt ? undefined : "cb-wide"} style={{ width: 96, textAlign: "right" }}>{s.returnedAt && <Tag tone="green">Вернулся</Tag>}</span>
            </Link>
          ))}
      </section>
      {tab === "waiting" && waiting.length > SHOWN && !all && (
        <button type="button" className="crm-btn" style={{ alignSelf: "flex-start" }} onClick={() => setAll(true)}>
          Показать всех · {waiting.length}
        </button>
      )}

      {asking && data && <SwitchDialog data={data} onClose={() => setAsking(false)} onDone={() => { setAsking(false); load(); }} />}
      <style>{`@media (min-width: 701px) { .crm .cb-metrics { grid-template-columns: repeat(3, 1fr); } } @media (max-width: 700px) { .crm .cb-wide { display: none; } }`}</style>
    </div>
  );
}

function Person({ name, phone, kind }: { name: string | null; phone: string; kind: LoyaltyComebackKind }) {
  return (
    <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
      <Avatar name={name} size={26} />
      <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, alignItems: "flex-start" }}>
        <span style={{ fontWeight: 500, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name ?? fmtPhone(phone)}</span>
        <Tag tone={TONES[kind]} style={{ height: 20, fontSize: 12 }}>{LOYALTY_COMEBACK_KIND_LABELS_RU[kind]}</Tag>
      </span>
    </span>
  );
}

function SwitchDialog({ data, onClose, onDone }: { data: CrmComebackDto; onClose: () => void; onDone: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.crm.comebackSwitch(!data.enabled);
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось сохранить");
      setSaving(false);
    }
  };
  const gifts = data.totals[LoyaltyComebackKind.GIFT];
  return (
    <CrmModal
      title={data.enabled ? "Выключить отправку?" : "Включить отправку?"}
      onClose={onClose}
      width={460}
      footer={
        <>
          <button type="button" className="crm-btn ghost" onClick={onClose}>Отмена</button>
          <button type="button" className="crm-btn primary" onClick={save} disabled={saving}>
            {saving ? "Сохраняю…" : data.enabled ? "Выключить" : "Включить"}
          </button>
        </>
      }
    >
      {error && <div className="crm-error">{error}</div>}
      {data.enabled ? (
        <span>Новых сообщений не будет. Подаренные бонусы останутся у клиентов.</span>
      ) : (
        <>
          <span>
            Сообщение получат {clients(data.waiting.length)}: до {COMEBACK_RULES.dailyLimit} в день, с {COMEBACK_RULES.fromHour}:00 до {COMEBACK_RULES.toHour}:00.
          </span>
          {gifts > 0 && (
            <span>
              Подарок {COMEBACK_RULES.giftPoints} бонусов — {clients(gifts)}, всего {num.format(gifts * COMEBACK_RULES.giftPoints)} бонусов.
            </span>
          )}
          {data.silent > 0 && <span className="tx2">Без уведомления на телефон — {clients(data.silent)}: сообщение будет ждать в приложении.</span>}
        </>
      )}
    </CrmModal>
  );
}
