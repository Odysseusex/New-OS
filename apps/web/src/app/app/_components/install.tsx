"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { storageGet, storageSet } from "@/lib/club-api";
import { ArrowDown, Check, Copy, Download, MoreHorizontal, MoreVertical, PlusSquare, Share } from "lucide-react";

// Before sign-in in a phone's BROWSER: «add the app to your home screen first».
// The sign-in form then appears in the app opened from its icon (on an iPhone a
// home-screen app has its own storage, so a sign-in made in Safari would be
// asked again there). No way past it in a browser (owner, 14.11.2026): whoever
// does not install is registered at the till by phone number. A computer gets
// a QR to open the app on the phone.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// Chrome fires its install offer once, soon after the page loads — caught here,
// at import, long before the gate is on screen.
let offer: InstallEvent | null = null;
let installed = false;
const watchers = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    offer = e as InstallEvent;
    watchers.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    offer = null;
    watchers.forEach((f) => f());
  });
}

export interface InstallEnv {
  os: "ios" | "android" | "desktop";
  // Opened inside another app (Instagram, Telegram…): nothing can be installed from there.
  inApp: boolean;
  safari: boolean;
  // Safari 26+: «Поделиться» sits behind «•••».
  compactSafari: boolean;
  ipad: boolean;
}

// Android only: the person said the icon is on the screen. Some Android browsers
// (Yandex, Opera, Mi…) make only a plain shortcut that opens in the browser
// itself, so the app never looks "installed" — owner, 15.11.2026. On Android the
// shortcut shares the browser's storage, so a sign-in here holds there too.
const ICON_KEY = "aa.club.androidIconAdded";
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Telegram|TikTok|musical_ly|Bytedance|Line\/|VKClient|; wv\)/i;

export function isStandalone(): boolean {
  try {
    return (
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: minimal-ui)").matches
    );
  } catch {
    return false;
  }
}

// The phone this page is open on, or null when no gate is due (already the
// installed app).
export function installEnv(): InstallEnv | null {
  try {
    if (isStandalone()) return null;
    const ua = navigator.userAgent;
    const ipad = /ipad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (/iphone|ipod/i.test(ua) || ipad) {
      const other = /CriOS|FxiOS|EdgiOS|YaBrowser|OPiOS|OPT\//i.test(ua);
      const inApp = IN_APP.test(ua) || !/Safari\//i.test(ua);
      const version = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
      return { os: "ios", inApp, safari: !inApp && !other, compactSafari: version >= 26, ipad };
    }
    if (/android/i.test(ua) && storageGet(ICON_KEY) === "1") return null;
    if (/android/i.test(ua)) return { os: "android", inApp: IN_APP.test(ua), safari: false, compactSafari: false, ipad: false };
    return { os: "desktop", inApp: false, safari: false, compactSafari: false, ipad: false };
  } catch {
    return null;
  }
}

export function InstallGate({ env, onDone }: { env: InstallEnv; onDone: () => void }) {
  return (
    <main className="aa-frame no-tabs aa-fade aa-install">
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center", paddingTop: 18 }}>
        <img src="/site/app/icon-192.png" alt="Ar Amir" className="aa-install-icon" />
        <span className="aa-eyebrow">Бонусная карта</span>
        <h1 className="aa-h1" style={{ fontSize: 32 }}>
          Добавьте Ar Amir на экран телефона
        </h1>
        <p className="aa-sub" style={{ maxWidth: 340 }}>
          {env.os === "desktop" ? "Бонусная карта открывается на телефоне." : "Карта будет открываться со значка, как обычное приложение."}
        </p>
      </div>

      {env.os === "desktop" ? <Desktop /> : env.inApp ? <InApp env={env} /> : env.os === "android" ? <Android onDone={onDone} /> : <Ios env={env} />}
      {env.os === "ios" && env.safari && !env.inApp && !env.ipad && (
        <div className="aa-install-arrow" aria-hidden>
          <ArrowDown size={26} />
        </div>
      )}
    </main>
  );
}

function Android({ onDone }: { onDone: () => void }) {
  const [, tick] = useState(0);
  const [state, setState] = useState<"idle" | "installing" | "manual">("idle");
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    watchers.add(f);
    // A browser that makes no offer of its own (or the app is already there): the way by hand.
    const id = window.setTimeout(() => setState((s) => (s === "idle" && !offer ? "manual" : s)), 3500);
    return () => {
      watchers.delete(f);
      window.clearTimeout(id);
    };
  }, []);

  const install = async () => {
    const e = offer;
    if (!e) {
      setState("manual");
      return;
    }
    try {
      await e.prompt();
      const choice = await e.userChoice;
      offer = null;
      setState(choice.outcome === "accepted" ? "installing" : "manual");
    } catch {
      setState("manual");
    }
  };

  // Many Android phones (Huawei / Honor without Google services, Xiaomi, Oppo,
  // Vivo…) report «installed» while no icon appears: the browser is not allowed
  // to put shortcuts on the home screen, or cannot build the app without Google
  // (owner, 17.11.2026). The customer must never be stuck here, so the way in
  // from this very page is always offered (Android shares the browser's storage).
  const enter = () => {
    try {
      storageSet(ICON_KEY, "1");
    } catch {
      // asked again next time, nothing worse
    }
    onDone();
  };
  const noIcon = (
    <div className="aa-no-icon">
      <b>Значка нет на экране?</b>
      <span>
        На некоторых телефонах браузеру нужно разрешение: Настройки → Приложения → ваш браузер → Права (Разрешения) → «Ярлыки
        на рабочем столе». Или просто войдите здесь — карта будет работать в браузере.
      </span>
      <button type="button" className="aa-btn primary" onClick={enter}>
        Войти здесь
      </button>
    </div>
  );

  if (installed || state === "installing") {
    return (
      <section className="aa-panel aa-install-done">
        <Check size={28} />
        <b>{installed ? "Готово" : "Устанавливается…"}</b>
        <p>Значок Ar Amir {installed ? "уже на экране телефона" : "появится на экране телефона через несколько секунд"}. Откройте приложение с него и войдите по номеру.</p>
        {noIcon}
      </section>
    );
  }
  return (
    <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {(offer || state === "idle") && (
        <button type="button" className="aa-btn primary" onClick={install}>
          <Download size={20} /> Установить приложение
        </button>
      )}
      {state === "manual" && (
        <ol className="aa-steps">
          <li>
            <b>1</b>
            <span>
              Откройте меню браузера <MoreVertical size={16} className="aa-ic" /> вверху или внизу экрана.
            </span>
          </li>
          <li>
            <b>2</b>
            <span>Выберите «Добавить на гл. экран» или «Установить приложение».</span>
          </li>
          <li>
            <b>3</b>
            <span>Когда значок Ar Amir появится на экране, нажмите кнопку ниже.</span>
          </li>
        </ol>
      )}
      {state === "manual" && (
        <button type="button" className="aa-btn ghost" onClick={enter}>
          <Check size={18} /> Значок добавлен — войти
        </button>
      )}
      {state === "manual" && noIcon}
    </section>
  );
}

function Ios({ env }: { env: InstallEnv }) {
  return (
    <section className="aa-panel">
      <ol className="aa-steps">
        {env.safari && env.compactSafari && (
          <li>
            <b>1</b>
            <span>
              Нажмите <MoreHorizontal size={18} className="aa-ic" /> внизу экрана.
            </span>
          </li>
        )}
        <li>
          <b>{env.safari && env.compactSafari ? 2 : 1}</b>
          <span>
            Нажмите «Поделиться» <Share size={17} className="aa-ic" />
            {env.safari ? (env.compactSafari ? "." : env.ipad ? " вверху экрана." : " внизу экрана.") : " в строке адреса или в меню браузера."}
            {env.safari && !env.compactSafari && !env.ipad && (
              <span className="aa-step-note">
                Нет такого значка? Сначала нажмите <MoreHorizontal size={15} className="aa-ic" />
              </span>
            )}
          </span>
        </li>
        <li>
          <b>{env.safari && env.compactSafari ? 3 : 2}</b>
          <span>
            Пролистайте вниз и выберите «На экран „Домой“» <PlusSquare size={17} className="aa-ic" />, затем «Добавить».
          </span>
        </li>
        <li>
          <b>{env.safari && env.compactSafari ? 4 : 3}</b>
          <span>Откройте Ar Amir со значка и войдите по номеру.</span>
        </li>
      </ol>
    </section>
  );
}

// Inside Instagram / Telegram and the like: the page has to be opened in the
// phone's real browser first.
function InApp({ env }: { env: InstallEnv }) {
  const [copied, setCopied] = useState(false);
  const href = typeof window === "undefined" ? "" : `${window.location.origin}/app`;
  const browser = env.os === "ios" ? "Safari" : "Chrome";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ margin: 0 }}>
        Эта страница открыта внутри другого приложения. Откройте её в {browser} — там Ar Amir добавляется на экран телефона.
      </p>
      {env.os === "android" && (
        <a className="aa-btn primary" href={`intent://${href.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`}>
          Открыть в Chrome
        </a>
      )}
      <ol className="aa-steps">
        <li>
          <b>1</b>
          <span>
            Нажмите <MoreHorizontal size={18} className="aa-ic" /> или <MoreVertical size={16} className="aa-ic" /> в углу экрана.
          </span>
        </li>
        <li>
          <b>2</b>
          <span>Выберите «Открыть в {browser}» или «Открыть в браузере».</span>
        </li>
      </ol>
      <button type="button" className="aa-btn ghost" onClick={copy}>
        {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? "Ссылка скопирована" : "Скопировать ссылку"}
      </button>
    </section>
  );
}

// A computer: the card lives on the phone.
function Desktop() {
  const href = typeof window === "undefined" ? "" : `${window.location.origin}/app`;
  return (
    <section className="aa-panel" style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }}>
      <div style={{ background: "#fff", padding: 12, borderRadius: 12 }}>
        <QRCodeSVG value={href} size={180} level="M" bgColor="#ffffff" fgColor="#000000" />
      </div>
      <p style={{ margin: 0 }}>Наведите камеру телефона на код.</p>
    </section>
  );
}
