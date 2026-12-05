import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getToken, onUnauthorized, setToken } from './api';
import type { AuthUser, Role } from './types';

export interface RegisterInput {
  email: string;
  password: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone?: string;
  companyName?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
  updateSessionToken: (token: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const USER_KEY = 'activejobz_user';

function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadStoredUser);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getToken()));

  const clearSession = useCallback(() => {
    setToken(null);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    onUnauthorized(clearSession);
    return () => onUnauthorized(null);
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<void> {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const data = await api<{ user: AuthUser }>('/auth/me');
        if (cancelled) return;
        setUser(data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      } catch {
        if (cancelled) return;
        clearSession();
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ user: AuthUser; token: string }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    return data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await api<{ user: AuthUser; token: string }>('/auth/register', {
      method: 'POST',
      body: input,
    });
    setToken(data.token);
    setUser(data.user);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    return data.user;
  }, []);

  const logout = useCallback(() => {
    if (getToken()) {
      void api('/auth/logout', { method: 'POST' }).catch(() => {
        // Best-effort server token revocation.
      });
    }
    clearSession();
  }, [clearSession]);

  const refresh = useCallback(async () => {
    const data = await api<{ user: AuthUser }>('/auth/me');
    setUser(data.user);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  }, []);

  const updateSessionToken = useCallback((token: string) => {
    setToken(token);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refresh, updateSessionToken }),
    [user, loading, login, register, logout, refresh, updateSessionToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
