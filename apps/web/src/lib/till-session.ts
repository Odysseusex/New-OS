import { api } from "./api";

// The till's login is renewed while the till is in use (owner, 10.12.2026: cashiers got «Unauthorized»
// mid-shift — a login lives 8 hours and the monoblock stays open all day). Every 15 minutes while the
// screen is visible, a login older than 30 minutes is swapped for a fresh one; so is the point's shared
// till login kept aside. A login that has already run out is not renewed (the server refuses it).
const RENEW_AFTER_MS = 30 * 60_000;
const CHECK_EVERY_MS = 15 * 60_000;
const DEVICE_TOKEN_KEY = "bakery_device_token";

function issuedAt(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { iat?: number };
    return typeof payload.iat === "number" ? payload.iat * 1000 : null;
  } catch {
    return null;
  }
}

async function renew(key: string, useOwnHeader: boolean) {
  const token = localStorage.getItem(key);
  if (!token) return;
  const iat = issuedAt(token);
  if (iat !== null && Date.now() - iat < RENEW_AFTER_MS) return;
  try {
    const { accessToken } = await api.tillPin.refresh(useOwnHeader ? token : undefined);
    // Only if nobody switched the login meanwhile (a PIN typed while the request was on its way).
    if (localStorage.getItem(key) === token) localStorage.setItem(key, accessToken);
  } catch {
    // Not renewed (no network, or already expired): the next check tries again.
  }
}

export function keepTillSessionAlive(): () => void {
  const tick = () => {
    if (document.visibilityState !== "visible") return;
    void renew("bakery_token", false);
    void renew(DEVICE_TOKEN_KEY, true);
  };
  tick();
  const timer = window.setInterval(tick, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", tick);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}
