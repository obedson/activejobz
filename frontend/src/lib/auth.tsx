import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getToken, onUnauthorized, setToken } from './api';
import { identifyAnalytics, resetAnalytics } from './analytics';
import type { GoogleAuthPayload } from './googleAuth';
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

export interface PendingGoogleSession {
  token: string;
  user: AuthUser;
  pending: true;
}

export interface StoredSession {
  token: string;
  user: AuthUser;
  pending?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  pendingGoogle: PendingGoogleSession | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  completeGoogleSignup: (role: Role, companyName?: string) => Promise<AuthUser>;
  exchangeGoogleCredential: (payload: GoogleAuthPayload, role?: Role) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
  updateSessionToken: (token: string) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const SESSION_KEY = 'activejobz_session';

function loadStoredSession(): StoredSession | null {
  try {
    const legacy = localStorage.getItem('activejobz_user');
    if (legacy) localStorage.removeItem('activejobz_user');
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

const LEGACY_USER_KEY = 'activejobz_user';

function persistSession(session: StoredSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  // Keep the legacy key in sync through the transition so a cached user is
  // still available if any code still reads it.
  localStorage.setItem(LEGACY_USER_KEY, JSON.stringify(session.user));
}

function clearStoredSession(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(LEGACY_USER_KEY);
}

function toUser(session: StoredSession): AuthUser {
  return session.user;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialSession] = useState<StoredSession | null>(loadStoredSession);
  const [user, setUser] = useState<AuthUser | null>(
    initialSession && !initialSession.pending ? toUser(initialSession) : null,
  );
  const [pendingGoogle, setPendingGoogle] = useState<PendingGoogleSession | null>(
    initialSession?.pending ? { token: initialSession.token, user: initialSession.user, pending: true } : null,
  );
  const [loading, setLoading] = useState<boolean>(() => Boolean(initialSession && !initialSession.pending));

  const clearSession = useCallback(() => {
    setToken(null);
    clearStoredSession();
    setUser(null);
    setPendingGoogle(null);
  }, []);

  useEffect(() => {
    onUnauthorized(clearSession);
    return () => onUnauthorized(null);
  }, [clearSession]);

  useEffect(() => {
    if (user) identifyAnalytics(user);
    else resetAnalytics();
  }, [user]);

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
        const session = loadStoredSession();
        persistSession({ token: getToken() as string, user: data.user });
        if (session?.pending) setPendingGoogle(null);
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
    setPendingGoogle(null);
    persistSession({ token: data.token, user: data.user });
    return data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await api<{ user: AuthUser; token: string }>('/auth/register', {
      method: 'POST',
      body: input,
    });
    setToken(data.token);
    setUser(data.user);
    setPendingGoogle(null);
    persistSession({ token: data.token, user: data.user });
    return data.user;
  }, []);

  const exchangeGoogleCredential = useCallback(async (payload: GoogleAuthPayload, role?: Role) => {
    const data = await api<{ user: AuthUser; token: string; isNewAccount: boolean }>('/auth/google', {
      method: 'POST',
      body: { ...payload, role },
    });
    if (data.isNewAccount) {
      const pending: PendingGoogleSession = { token: data.token, user: data.user, pending: true };
      setPendingGoogle(pending);
      persistSession({ token: data.token, user: data.user, pending: true });
      return data.user;
    }
    setToken(data.token);
    setUser(data.user);
    persistSession({ token: data.token, user: data.user });
    return data.user;
  }, []);

  const completeGoogleSignup = useCallback(async (role: Role, companyName?: string) => {
    const pending = pendingGoogle ?? loadStoredSession();
    if (!pending?.pending) {
      throw new Error('This Google sign-in session has expired. Please sign in again.');
    }
    const data = await api<{ user: AuthUser; token: string }>('/auth/google/finalize', {
      method: 'POST',
      body: { pendingToken: pending.token, role, companyName },
    });
    setToken(data.token);
    setUser(data.user);
    setPendingGoogle(null);
    persistSession({ token: data.token, user: data.user });
    return data.user;
  }, [pendingGoogle]);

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
    const session = loadStoredSession();
    persistSession({ token: session?.token ?? (getToken() as string), user: data.user });
  }, []);

  const updateSessionToken = useCallback((token: string) => {
    setToken(token);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      pendingGoogle,
      login,
      register,
      completeGoogleSignup,
      exchangeGoogleCredential,
      logout,
      refresh,
      updateSessionToken,
    }),
    [
      user,
      loading,
      pendingGoogle,
      login,
      register,
      completeGoogleSignup,
      exchangeGoogleCredential,
      logout,
      refresh,
      updateSessionToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
