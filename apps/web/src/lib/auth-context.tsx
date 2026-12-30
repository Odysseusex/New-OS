"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CurrentUserDto } from "@bakery-os/shared";
import { api, ApiError } from "./api";
import { homeFor } from "./nav";
import { ServerWaitNotice } from "@/components/server-wait-notice";

interface AuthContextValue {
  user: CurrentUserDto | null;
  isLoading: boolean;
  login: (email: string, password: string, next?: string | null) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUserDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // This provider wraps EVERY page, the customer app and the public site too. A browser that refuses
    // the site its storage throws on the read, and that took ar-amir.com/app down for a customer
    // (12.12.2026): such a browser simply has no saved staff login.
    let token: string | null = null;
    try {
      token = localStorage.getItem("bakery_token");
    } catch {
      token = null;
    }
    if (!token) {
      setIsLoading(false);
      return;
    }
    // Only the server's own «no» ends a login. No answer (it is restarting, the phone lost its connection) used to
    // end it too: the owner was thrown out to the sign-in screen exactly when signing in could not work (29.12.2026).
    let stopped = false;
    const load = async () => {
      while (!stopped) {
        try {
          const me = await api.me();
          if (stopped) return;
          setUser(me);
          break;
        } catch (err) {
          const status = err instanceof ApiError ? err.status : undefined;
          if (status === 401 || status === 403) {
            try {
              // Unless somebody signed in meanwhile.
              if (localStorage.getItem("bakery_token") === token) localStorage.removeItem("bakery_token");
            } catch {
              // nothing stored
            }
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 3_000));
        }
      }
      if (!stopped) setIsLoading(false);
    };
    void load();
    return () => {
      stopped = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string, next?: string | null) => {
      const response = await api.login(email, password);
      localStorage.setItem("bakery_token", response.accessToken);
      setUser(response.user);
      // Cashier logins land straight on the till, an operator on «Продажи» —
      // see (app)/layout.tsx, which also enforces this on every later navigation.
      // Only a path inside this app (never «//host» or a full URL) is followed.
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") && next !== "/login" ? next : null;
      router.push(safeNext ?? homeFor(response.user.role));
    },
    [router],
  );

  const logout = useCallback(() => {
    localStorage.removeItem("bakery_token");
    localStorage.removeItem("bakery_device_token");
    setUser(null);
    router.push("/login");
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      <ServerWaitNotice />
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export { ApiError };
