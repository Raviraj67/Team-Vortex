'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Database,
  Eye,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Network,
  Radar,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { echoApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SplashCursor } from '@/components/reactbits/SafeClientEffects';

const NAV_ITEMS = [
  { href: '/', label: 'Command Overview', icon: LayoutDashboard, badge: 'HUB' },
  { href: '/ask', label: 'Ask Echo', icon: MessageSquareText, badge: 'RAG' },
  { href: '/discovery', label: 'Echo Radar', icon: Radar, badge: 'RADAR' },
  { href: '/graph', label: 'Knowledge Graph', icon: Network, badge: 'GRAPH' },
  { href: '/repository', label: 'Knowledge Vault', icon: Database, badge: 'VAULT' },
  { href: '/reviewer', label: 'Echo Improve', icon: ShieldCheck, badge: 'REVIEW' },
  { href: '/resilience', label: 'Infra Monitor', icon: Activity, badge: 'HEALTH' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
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
    setTokenSession,
    signInWithSupabase,
    clearSession,
    setDemoMode,
    setSplashCursorEnabled,
  } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'token' | 'supabase'>('token');
  const [tokenInput, setTokenInput] = useState(token);
  const [deptInput, setDeptInput] = useState(department);
  const [adminInput, setAdminInput] = useState(isAdmin);
  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [supaUrlInput, setSupaUrlInput] = useState(supabaseUrl);
  const [supaKeyInput, setSupaKeyInput] = useState(supabaseAnonKey);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const healthQuery = useQuery({
    queryKey: ['health', apiBaseUrl],
    queryFn: () => echoApi.health({ baseUrl: apiBaseUrl }),
    refetchInterval: 15_000,
    retry: false,
  });

  const isHealthy = healthQuery.data?.status === 'healthy';
  const isBackendReachable = healthQuery.isSuccess;

  const openModal = () => {
    setTokenInput(token);
    setDeptInput(department);
    setAdminInput(isAdmin);
    setUrlInput(apiBaseUrl);
    setSupaUrlInput(supabaseUrl);
    setSupaKeyInput(supabaseAnonKey);
    setAuthError('');
    setAuthModalOpen(true);
  };

  const handleSaveToken = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(urlInput);
    setTokenSession({
      token: tokenInput,
      department: deptInput || 'engineering',
      isAdmin: adminInput,
      email: tokenInput ? 'token-session' : '',
    });
    setAuthModalOpen(false);
  };

  const handleSupabaseLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      setApiBaseUrl(urlInput);
      await signInWithSupabase(emailInput, passwordInput, supaUrlInput, supaKeyInput);
      setPasswordInput('');
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen bg-[#090a0c] text-zinc-100">
      {splashCursorEnabled && (
        <SplashCursor
          colors={['#e07a38', '#d99b26', '#f4f4f5']}
          rainbow={false}
          quality="low"
          intensity={0.5}
          size={0.65}
          glow={0.15}
          zIndex={40}
        />
      )}

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/[0.08] bg-[#0d0e11] transition-transform duration-150 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-15 items-center justify-between border-b border-white/[0.08] px-5">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e07a38]/40 bg-[#e07a38]/15">
              <span className="font-mono text-xs font-bold text-[#f09b63]">EC</span>
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-zinc-100">Project Echo</div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                Org Memory
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'group flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-colors',
                  active
                    ? 'bg-white/[0.07] text-white border border-white/[0.1]'
                    : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200 border border-transparent'
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      'h-4 w-4 transition-colors',
                      active ? 'text-[#e07a38]' : 'text-zinc-500 group-hover:text-zinc-300'
                    )}
                  />
                  {item.label}
                </span>
                <span
                  className={cn(
                    'font-mono text-[9px] tracking-wider',
                    active ? 'text-[#f09b63]' : 'text-zinc-600 group-hover:text-zinc-400'
                  )}
                >
                  {item.badge}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.08] p-3">
          <div className="rounded-xl border border-white/[0.08] bg-[#13151a] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Session</span>
              {demoMode ? (
                <Badge variant="warning">Preview</Badge>
              ) : token ? (
                <Badge variant="success">Live Auth</Badge>
              ) : (
                <Badge variant="secondary">Unbound</Badge>
              )}
            </div>
            <div className="mt-2 truncate text-xs font-medium text-zinc-200">
              {demoMode
                ? 'Sandbox Demo Workspace'
                : userEmail || (token ? `Dept: ${department}` : 'Sign in or enable preview')}
            </div>
            <div className="mt-2.5 flex gap-1.5">
              <Button size="sm" variant="secondary" className="w-full text-xs" onClick={openModal}>
                <KeyRound className="h-3.5 w-3.5" />
                {token ? 'Session' : 'Connect'}
              </Button>
              {!token && (
                <Button
                  size="sm"
                  variant={demoMode ? 'accent' : 'outline'}
                  className="px-2.5 text-xs"
                  onClick={() => setDemoMode(!demoMode)}
                  title="Toggle offline sandbox preview data"
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-15 items-center justify-between border-b border-white/[0.08] bg-[#090a0c]/95 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-white/10 p-2 text-zinc-300 hover:bg-white/5 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-500">
              <span className="font-mono uppercase tracking-wider">Endpoint</span>
              <span className="rounded-md border border-white/[0.06] bg-[#111317] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                {apiBaseUrl}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSplashCursorEnabled(!splashCursorEnabled)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                splashCursorEnabled
                  ? 'border-[#e07a38]/40 bg-[#e07a38]/12 text-[#f09b63]'
                  : 'border-white/10 bg-[#111317] text-zinc-400 hover:text-zinc-200'
              )}
              title="Toggle WebGL fluid cursor effect (off by default for 60fps performance)"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {splashCursorEnabled ? 'Fluid FX: On' : 'Fluid FX: Off'}
              </span>
            </button>

            <Link
              href="/resilience"
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                isBackendReachable
                  ? isHealthy
                    ? 'border-[#34a875]/35 bg-[#34a875]/10 text-[#5fd19d]'
                    : 'border-[#d99b26]/35 bg-[#d99b26]/10 text-[#eab64d]'
                  : 'border-white/10 bg-[#111317] text-zinc-400'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isBackendReachable
                    ? isHealthy
                      ? 'bg-[#34a875]'
                      : 'bg-[#d99b26]'
                    : 'bg-zinc-500'
                )}
              />
              {isBackendReachable
                ? isHealthy
                  ? `Live · ${healthQuery.data?.database_ms ?? 0}ms`
                  : `Degraded · ${healthQuery.data?.database ?? 'db'}`
                : 'Backend Offline'}
            </Link>

            <Button size="sm" variant="outline" onClick={openModal}>
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{token ? 'Auth' : 'Sign In'}</span>
            </Button>
          </div>
        </header>

        <main className="relative flex-1 overflow-x-hidden">{children}</main>
      </div>

      {/* Auth / Workspace Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#111317] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Workspace Connection</h2>
                <p className="text-xs text-zinc-400">
                  Connect to FastAPI backend with a Demo/Bearer token or Supabase credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex gap-1 rounded-lg bg-[#090a0c] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setAuthTab('token')}
                className={cn(
                  'flex-1 rounded-md py-1.5 text-xs font-medium transition cursor-pointer',
                  authTab === 'token' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                )}
              >
                Bearer / Demo Token
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('supabase')}
                className={cn(
                  'flex-1 rounded-md py-1.5 text-xs font-medium transition cursor-pointer',
                  authTab === 'supabase' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                )}
              >
                Supabase Login
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Backend API URL</label>
                <Input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="http://127.0.0.1:8000"
                />
              </div>

              {authTab === 'token' ? (
                <form onSubmit={handleSaveToken} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">
                      Bearer / Demo Token
                    </label>
                    <Input
                      type="password"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Paste DEMO_TOKEN or Supabase access_token"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-300">Department</label>
                      <Input
                        value={deptInput}
                        onChange={(e) => setDeptInput(e.target.value)}
                        placeholder="engineering"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={adminInput}
                          onChange={(e) => setAdminInput(e.target.checked)}
                          className="h-4 w-4 rounded border-white/20 bg-zinc-900 accent-[#e07a38]"
                        />
                        Admin role (Solutions)
                      </label>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    {token ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          clearSession();
                          setTokenInput('');
                        }}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Clear Token
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDemoMode(true);
                          setAuthModalOpen(false);
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Use Sandbox Preview
                      </Button>
                    )}
                    <Button type="submit" size="sm">
                      Save Connection
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSupabaseLogin} className="space-y-3">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-300">
                        Supabase URL
                      </label>
                      <Input
                        value={supaUrlInput}
                        onChange={(e) => setSupaUrlInput(e.target.value)}
                        placeholder="https://xxx.supabase.co"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-zinc-300">
                        Supabase Anon Key
                      </label>
                      <Input
                        type="password"
                        value={supaKeyInput}
                        onChange={(e) => setSupaKeyInput(e.target.value)}
                        placeholder="eyJhbGciOi..."
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">Email</label>
                    <Input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="engineer@company.com"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">Password</label>
                    <Input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                    />
                  </div>
                  {authError && (
                    <div className="rounded-lg border border-[#dc4e42]/35 bg-[#dc4e42]/10 px-3 py-2 text-xs text-[#f0837a]">
                      {authError}
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDemoMode(true);
                        setAuthModalOpen(false);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Use Sandbox Preview
                    </Button>
                    <Button type="submit" size="sm" disabled={authBusy}>
                      {authBusy ? 'Signing in...' : 'Sign In'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
