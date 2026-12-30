// The server restarting or waking up (29.12.2026: the owner's phone was thrown out to the sign-in screen and could not
// come back for ten minutes). While it is down EVERY request of an open screen used to fail and be sent again; a burst
// like that makes the hosting refuse the phone altogether («429») and the wait only grows. So: one quiet question
// every few seconds, everybody else waits for its answer.
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
const ASK_EVERY_MS = 5_000;
const GIVE_UP_AFTER_MS = 120_000;

// No answer at all (the browser's own TypeError), or the hosting answering in place of our server.
export function isServerDown(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const refusal = err as { status?: number; answered?: boolean } | null;
  // «Слишком много попыток» of our own sign-in guard is an answer, not an outage.
  if (refusal?.answered) return false;
  const status = refusal?.status;
  return status === 429 || status === 502 || status === 503 || status === 504;
}

let current: Promise<boolean> | null = null;
const listeners = new Set<(waiting: boolean) => void>();
const tell = (waiting: boolean) => listeners.forEach((l) => l(waiting));

export function onServerWait(listener: (waiting: boolean) => void): () => void {
  listeners.add(listener);
  listener(current !== null);
  return () => listeners.delete(listener);
}

// true = the server answers again; false = it did not within two minutes.
export function waitForServer(): Promise<boolean> {
  if (!current) {
    current = ask().finally(() => {
      current = null;
      tell(false);
    });
    tell(true);
  }
  return current;
}

async function ask(): Promise<boolean> {
  const until = Date.now() + GIVE_UP_AFTER_MS;
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, ASK_EVERY_MS));
    try {
      if ((await fetch(`${API_URL}/health`, { cache: "no-store" })).ok) return true;
    } catch {
      // Still down.
    }
  }
  return false;
}
