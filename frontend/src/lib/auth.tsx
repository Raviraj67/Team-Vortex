'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface AuthState {
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  token: string;
  userEmail: string;
  department: string;
  isAdmin: boolean;
  demoMode: boolean;
  splashCursorEnabled: boolean;
  setApiBaseUrl: (url: string) => void;
  setSupabaseConfig: (url: string, anonKey: string) => void;
  setTokenSession: (opts: { token: string; email?: string; department?: string; isAdmin?: boolean }) => void;
  signInWithSupabase: (
    email: string,
    password: string,
    overrideUrl?: string,
    overrideKey?: string
  ) => Promise<void>;
  clearSession: () => void;
  setDemoMode: (enabled: boolean) => void;
  setSplashCursorEnabled: (enabled: boolean) => void;
}

const DEFAULT_API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
const ENV_SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const ENV_SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const STORAGE_KEY = 'echo_workspace_session_v1';

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [apiBaseUrl, setApiBaseUrlState] = useState(DEFAULT_API_URL);
  const [supabaseUrl, setSupabaseUrl] = useState(ENV_SUPABASE_URL);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(ENV_SUPABASE_ANON_KEY);
  const [token, setToken] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [department, setDepartment] = useState('engineering');
  const [isAdmin, setIsAdmin] = useState(false);
  const [demoMode, setDemoModeState] = useState(false);
  const [splashCursorEnabled, setSplashCursorEnabledState] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.apiBaseUrl) setApiBaseUrlState(parsed.apiBaseUrl);
      if (typeof parsed.supabaseUrl === 'string' && parsed.supabaseUrl) {
        setSupabaseUrl(parsed.supabaseUrl);
      }
      if (typeof parsed.supabaseAnonKey === 'string' && parsed.supabaseAnonKey) {
        setSupabaseAnonKey(parsed.supabaseAnonKey);
      }
      if (typeof parsed.token === 'string') setToken(parsed.token);
      if (typeof parsed.userEmail === 'string') setUserEmail(parsed.userEmail);
      if (typeof parsed.department === 'string') setDepartment(parsed.department);
      if (typeof parsed.isAdmin === 'boolean') setIsAdmin(parsed.isAdmin);
      if (typeof parsed.demoMode === 'boolean') setDemoModeState(parsed.demoMode);
      if (typeof parsed.splashCursorEnabled === 'boolean') {
        setSplashCursorEnabledState(parsed.splashCursorEnabled);
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);

  const persist = useCallback(
    (patch: Partial<Record<string, unknown>>) => {
      try {
        const current = {
          apiBaseUrl,
          supabaseUrl,
          supabaseAnonKey,
          token,
          userEmail,
          department,
          isAdmin,
          demoMode,
          splashCursorEnabled,
          ...patch,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
      } catch {
        // ignore quota errors
      }
    },
    [
      apiBaseUrl,
      supabaseUrl,
      supabaseAnonKey,
      token,
      userEmail,
      department,
      isAdmin,
      demoMode,
      splashCursorEnabled,
    ]
  );

  const setApiBaseUrl = useCallback(
    (url: string) => {
      const clean = url.trim().replace(/\/$/, '') || DEFAULT_API_URL;
      setApiBaseUrlState(clean);
      persist({ apiBaseUrl: clean });
    },
    [persist]
  );

  const setSupabaseConfig = useCallback(
    (url: string, anonKey: string) => {
      const cleanUrl = url.trim().replace(/\/$/, '');
      const cleanKey = anonKey.trim();
      setSupabaseUrl(cleanUrl);
      setSupabaseAnonKey(cleanKey);
      persist({ supabaseUrl: cleanUrl, supabaseAnonKey: cleanKey });
    },
    [persist]
  );

  const setTokenSession = useCallback(
    (opts: { token: string; email?: string; department?: string; isAdmin?: boolean }) => {
      setToken(opts.token.trim());
      if (opts.email !== undefined) setUserEmail(opts.email);
      if (opts.department !== undefined) setDepartment(opts.department);
      if (opts.isAdmin !== undefined) setIsAdmin(opts.isAdmin);
      setDemoModeState(false);
      persist({
        token: opts.token.trim(),
        userEmail: opts.email ?? userEmail,
        department: opts.department ?? department,
        isAdmin: opts.isAdmin ?? isAdmin,
        demoMode: false,
      });
    },
    [department, isAdmin, persist, userEmail]
  );

  const signInWithSupabase = useCallback(
    async (email: string, password: string, overrideUrl?: string, overrideKey?: string) => {
      const targetUrl = (overrideUrl ?? supabaseUrl).trim().replace(/\/$/, '');
      const targetKey = (overrideKey ?? supabaseAnonKey).trim();
      if (!targetUrl || !targetKey) {
        throw new Error(
          'Enter your Supabase URL and Anon Key below (or set them in frontend/.env.local), or switch to Bearer / Demo Token.'
        );
      }
      setSupabaseConfig(targetUrl, targetKey);
      const res = await fetch(`${targetUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: targetKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.access_token) {
        throw new Error(payload.error_description || payload.msg || 'Supabase sign-in failed');
      }
      const meta = payload.user?.app_metadata || {};
      const dept =
        typeof meta.department === 'string' && meta.department ? meta.department : 'engineering';
      const admin = meta.echo_role === 'admin';
      setTokenSession({
        token: payload.access_token,
        email: payload.user?.email || email,
        department: dept,
        isAdmin: admin,
      });
    },
    [setSupabaseConfig, setTokenSession, supabaseAnonKey, supabaseUrl]
  );

  const clearSession = useCallback(() => {
    setToken('');
    setUserEmail('');
    setIsAdmin(false);
    persist({ token: '', userEmail: '', isAdmin: false });
  }, [persist]);

  const setDemoMode = useCallback(
    (enabled: boolean) => {
      setDemoModeState(enabled);
      persist({ demoMode: enabled });
    },
    [persist]
  );

  const setSplashCursorEnabled = useCallback(
    (enabled: boolean) => {
      setSplashCursorEnabledState(enabled);
      persist({ splashCursorEnabled: enabled });
    },
    [persist]
  );

  return (
    <AuthContext.Provider
      value={{
        apiBaseUrl,
        supabaseUrl,
        supabaseAnonKey,
        token,
        userEmail,
        department,
        isAdmin,
        demoMode,
        splashCursorEnabled,
        setApiBaseUrl,
        setSupabaseConfig,
        setTokenSession,
        signInWithSupabase,
        clearSession,
        setDemoMode,
        setSplashCursorEnabled,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
