import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiFetch, UNAUTHORIZED_EVENT } from "../api/client.ts";
import type { components } from "../api/schema.d.ts";
import { clearToken, getToken, setToken } from "./tokenStorage.ts";

export type CurrentUser = components["schemas"]["CurrentUser"];
export type AuthStatus = "loading" | "anonymous" | "authenticated";

export interface AuthValue {
  user: CurrentUser | null;
  status: AuthStatus;
  login: (username: string, password: string) => Promise<CurrentUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

// status: "loading" while restoring a session, then "anonymous" or "authenticated".
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() => (getToken() ? "loading" : "anonymous"));

  const loadCurrentUser = useCallback(async () => {
    const me = await apiFetch<CurrentUser>("/api/v1/auth/me/");
    setUser(me);
    setStatus("authenticated");
    return me;
  }, []);

  const forgetSession = useCallback(() => {
    clearToken();
    setUser(null);
    setStatus("anonymous");
  }, []);

  // Restore an existing token on page load.
  useEffect(() => {
    if (status !== "loading") return;
    loadCurrentUser().catch(forgetSession);
  }, [status, loadCurrentUser, forgetSession]);

  // A 401 from any request means the token is gone; the protected route redirects.
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, forgetSession);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, forgetSession);
  }, [forgetSession]);

  const login = useCallback(
    async (username: string, password: string) => {
      const { token } = await apiFetch<{ token: string }>("/api/v1/auth/token/", {
        method: "POST",
        body: { username, password },
      });
      setToken(token);
      try {
        return await loadCurrentUser();
      } catch (error) {
        forgetSession();
        throw error;
      }
    },
    [loadCurrentUser, forgetSession],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/v1/auth/logout/", { method: "POST" });
    } finally {
      forgetSession();
    }
  }, [forgetSession]);

  const value = useMemo(
    () => ({ user, status, login, logout }),
    [user, status, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
