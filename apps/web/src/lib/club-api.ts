import type {
  ClubBirthdayDto,
  ClubChatDto,
  ClubChatMessageDto,
  ClubInfoDto,
  ClubLoginStatusDto,
  ClubProfileDto,
  StartClubLoginDto,
  StartClubLoginRequestDto,
} from "@bakery-os/shared";

// The customer app's own client: its own token (never the staff one), its own
// storage keys. Every storage access is guarded — a private window may refuse.

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
const TOKEN_KEY = "aa.club.token";
const PENDING_KEY = "aa.club.pending";
const REQUEST_TIMEOUT_MS = 20_000;

export class ClubApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Some phones' browsers refuse a site its storage (cookies blocked in the settings): reading
// localStorage then THROWS, and an unguarded read took the whole app down («Application error»,
// 12.12.2026). Every read and write of the customer app goes through these two; without storage the
// values live in memory, so sign-in still works until the page is closed.
const memory = new Map<string, string>();

export function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export function storageSet(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
}

// The browser keeps nothing for this site: a sign-in lasts only while the page is open.
export function storageBlocked(): boolean {
  try {
    localStorage.getItem("aa.club.probe");
    return false;
  } catch {
    return true;
  }
}

const read = storageGet;
const write = storageSet;

export const clubToken = {
  get: () => read(TOKEN_KEY),
  set: (token: string | null) => write(TOKEN_KEY, token),
};

export type PendingLogin = StartClubLoginDto & { phone: string };

export const pendingLogin = {
  get(): PendingLogin | null {
    const raw = read(PENDING_KEY);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as PendingLogin;
      return new Date(value.expiresAt).getTime() > Date.now() ? value : null;
    } catch {
      return null;
    }
  },
  set: (value: PendingLogin | null) => write(PENDING_KEY, value ? JSON.stringify(value) : null),
};

async function request<T>(path: string, init: RequestInit = {}, withToken = false): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = withToken ? clubToken.get() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  // A request that never answers must not keep the app on its splash for ever (13.12.2026:
  // phones sat on the pulsing logo): after REQUEST_TIMEOUT_MS it is given up as «no connection».
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller?.signal,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    });
    text = await res.text();
  } catch {
    throw new ClubApiError("Нет связи. Проверьте интернет и попробуйте ещё раз.", 0);
  } finally {
    clearTimeout(timer);
  }
  const body = text ? (JSON.parse(text) as unknown) : null;
  if (!res.ok) {
    const message = (body as { message?: string | string[] } | null)?.message;
    throw new ClubApiError(Array.isArray(message) ? message[0] : message || "Что-то пошло не так. Попробуйте ещё раз.", res.status);
  }
  return body as T;
}

export const clubApi = {
  info: () => request<ClubInfoDto>("/club/info"),
  startLogin: (dto: StartClubLoginRequestDto) => request<StartClubLoginDto>("/club/login", { method: "POST", body: JSON.stringify(dto) }),
  loginStatus: (id: string, secret: string) =>
    request<ClubLoginStatusDto>(`/club/login/${encodeURIComponent(id)}/status`, { method: "POST", body: JSON.stringify({ secret }) }),
  me: () => request<ClubProfileDto>("/club/me", {}, true),
  rename: (name: string) => request<{ name: string | null }>("/club/me", { method: "PATCH", body: JSON.stringify({ name }) }, true),
  setBirthday: (dto: { day: number; month: number; year: number | null }) =>
    request<ClubBirthdayDto>("/club/me/birthday", { method: "POST", body: JSON.stringify(dto) }, true),
  logout: () => request<{ loggedOut: true }>("/club/logout", { method: "POST" }, true),
  chat: () => request<ClubChatDto>("/club/chat", {}, true),
  chatSend: (text: string) => request<ClubChatMessageDto>("/club/chat", { method: "POST", body: JSON.stringify({ text }) }, true),
  pushKey: () => request<{ publicKey: string }>("/club/push/key"),
  pushSubscribe: (dto: { endpoint: string; p256dh: string; auth: string }) =>
    request<{ subscribed: true }>("/club/push/subscribe", { method: "POST", body: JSON.stringify(dto) }, true),
  pushUnsubscribe: (endpoint: string) => request<{ subscribed: false }>("/club/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) }, true),
};
