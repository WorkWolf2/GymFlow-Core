import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Lock, LogOut, Menu, Moon, Search, Sun, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@core/auth/AuthContext';
import { useTheme } from '@core/theme/ThemeProvider';
import { httpClient } from '@core/api/httpClient';
import { realtimeClient, type RealtimeStatus } from '@core/ws/StompClient';
import { NfcAccessAlerts } from '@core/ws/NfcAccessAlerts';
import { cn } from '@core/utils/cn';
import { Button } from '@core/components/ui/button';
import { Input } from '@core/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@core/components/ui/dialog';

export interface NavItem {
  group?: string;
  label: string;
  to: string;
  icon: LucideIcon;
  permission?: string;
  featureKey?: string;
  pinProtected?: boolean;
}

interface AppShellProps {
  brandName: string;
  navItems: NavItem[];
}

export function AppShell({ brandName, navItems }: AppShellProps) {
  const { user, logout, switchTenant, hasPermission, hasFeature } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [wsStatus, setWsStatus] = useState<RealtimeStatus>(() => realtimeClient.getStatus());
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const [pinModalTarget, setPinModalTarget] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [verifyingPin, setVerifyingPin] = useState(false);

  useEffect(() => realtimeClient.onStatusChange(setWsStatus), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visibleNav = useMemo(
    () =>
      navItems.filter((item) => {
        if (item.permission && !hasPermission(item.permission)) return false;
        if (item.featureKey && !hasFeature(item.featureKey)) return false;
        return true;
      }),
    [navItems, hasPermission, hasFeature],
  );

  const groupedNav = useMemo(() => {
    const map = new Map<string, NavItem[]>();
    for (const item of visibleNav) {
      const key = item.group ?? '';
      const arr = map.get(key) ?? [];
      arr.push(item);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [visibleNav]);

  const quickFilteredNav = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return visibleNav;
    return visibleNav.filter((item) => item.label.toLowerCase().includes(q));
  }, [visibleNav, quickQuery]);

  const handleNavClick = (e: React.MouseEvent, item: NavItem) => {
    setMobileOpen(false);
    if (item.pinProtected && user?.pinRequired && !pinUnlocked) {
      e.preventDefault();
      setPinModalTarget(item.to);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingPin(true);
    try {
      const res = await httpClient.post<{ valid: boolean }>('/api/gym/settings/verify-pin', { pin: pinInput });
      if (res.valid) {
        setPinUnlocked(true);
        const target = pinModalTarget;
        setPinModalTarget(null);
        setPinInput('');
        if (target) navigate(target);
      } else {
        toast.error('PIN non valido');
      }
    } catch {
      toast.error('Errore verifica PIN');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-background-secondary select-none">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 shadow-inner">
            <img src="/images/logo.png" alt={brandName} className="h-5 w-5 object-contain" />
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-sm font-bold tracking-tight text-foreground">
                {user?.gymName ?? brandName}
              </span>
              <span className="rounded border border-primary/25 bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                {user?.gymSlug || 'SAAS'}
              </span>
            </div>
            <span className="text-[11px] leading-tight text-foreground-subtle">{brandName} Manager</span>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Navigation */}
      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3" aria-label="Navigazione principale">
        {groupedNav.map(([group, items]) => (
          <div key={group || 'default'} className="space-y-1">
            {group && (
              <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">
                {group}
              </p>
            )}
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={(e) => handleNavClick(e, item)}
                  className={({ isActive }) =>
                    cn(
                      'relative flex min-h-[38px] items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150 ease-out',
                      isActive
                        ? 'border border-primary/30 bg-primary/15 font-semibold text-foreground shadow-sm'
                        : 'text-foreground-muted hover:bg-surface-hover/80 hover:text-foreground',
                    )
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.pinProtected && user?.pinRequired && !pinUnlocked && (
                    <Lock className="h-3.5 w-3.5 opacity-60" />
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer user info */}
      <div className="space-y-2.5 border-t p-3">
        <div className="px-2 text-xs text-foreground-muted">
          <div className="truncate font-medium text-foreground">{user?.fullName || user?.email}</div>
          <div className="truncate text-[11px] text-foreground-subtle">
            {user?.role} · Piano {user?.planName}
          </div>
        </div>
        <Button variant="outline" size="sm" className="w-full justify-start text-xs" onClick={() => void handleLogout()}>
          <LogOut className="h-3.5 w-3.5" />
          Esci
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <aside className="hidden w-64 shrink-0 border-r bg-background-secondary shadow-subtle lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 border-r bg-background-secondary">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar matching topbar.html */}
        <header className="z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b bg-background-secondary/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-surface-border bg-surface text-foreground-muted hover:text-foreground lg:hidden"
              aria-label="Apri navigazione"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Quick Search (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              className="group flex h-9 w-full max-w-xs items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface/70 px-3 text-left transition-all duration-150 hover:border-white/[0.14] hover:bg-surface sm:max-w-sm"
              aria-label="Ricerca rapida (Ctrl+K)"
            >
              <span className="flex min-w-0 items-center gap-2 text-xs text-foreground-muted transition-colors group-hover:text-foreground">
                <Search className="h-3.5 w-3.5 shrink-0 text-foreground-subtle transition-colors group-hover:text-primary" />
                <span className="truncate">Cerca cliente, tessera, pagina...</span>
              </span>
              <kbd className="hidden shrink-0 rounded border border-white/[0.1] bg-background-tertiary px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground-muted shadow-subtle sm:inline-flex">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {/* Live STOMP status */}
            <div
              className="hidden items-center gap-1.5 rounded-full border border-surface-border bg-surface/60 px-2.5 py-1 text-[11px] font-medium text-foreground-muted md:inline-flex"
              title="Stato connessione tempo reale"
            >
              <span
                className={cn(
                  'inline-block size-2 rounded-full',
                  wsStatus === 'connected'
                    ? 'bg-emerald-500'
                    : wsStatus === 'connecting'
                      ? 'animate-pulse bg-amber-400'
                      : 'bg-zinc-500',
                )}
              />
              <span>
                {wsStatus === 'connected'
                  ? 'Live'
                  : wsStatus === 'connecting'
                    ? 'Connessione...'
                    : 'Offline'}
              </span>
            </div>

            {/* Multi-gym switcher */}
            {user && user.gyms.length > 1 && (
              <select
                value={user.gymId}
                onChange={(e) => void switchTenant(e.target.value)}
                className="rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                aria-label="Cambia palestra"
              >
                {user.gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            )}

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex size-9 items-center justify-center rounded-lg border border-surface-border bg-surface/70 text-foreground-muted transition-colors hover:bg-surface hover:text-foreground"
              aria-label="Cambia tema chiaro/scuro"
              title="Cambia tema"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Quick New Client CTA */}
            {hasPermission('USER_WRITE') && (
              <Link
                to="/clients/new"
                className="hidden h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary/90 hover:shadow-glow sm:inline-flex"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Nuovo Cliente</span>
              </Link>
            )}
          </div>
        </header>

        <main className="ambient-canvas flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
          <div className="app-page">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Quick Search Modal (Ctrl+K) */}
      <Dialog open={quickSearchOpen} onOpenChange={setQuickSearchOpen}>
        <DialogContent className="max-w-md p-4">
          <DialogHeader>
            <DialogTitle className="text-sm">Navigazione Rapida</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Vai a una sezione..."
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            autoFocus
          />
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {quickFilteredNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    setQuickSearchOpen(false);
                    setQuickQuery('');
                    navigate(item.to);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground-muted hover:bg-surface-hover hover:text-foreground"
                >
                  <Icon className="h-4 w-4 text-primary" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* PIN Lock Modal */}
      <Dialog open={Boolean(pinModalTarget)} onOpenChange={(open) => !open && setPinModalTarget(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader className="items-center text-center">
            <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary shadow-sm">
              <Lock className="h-7 w-7" />
            </div>
            <DialogTitle>Area Protetta da PIN</DialogTitle>
            <DialogDescription>Inserisci il PIN numerico per accedere a questa sezione.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleVerifyPin(e)} className="space-y-4">
            <Input
              type="password"
              inputMode="numeric"
              placeholder="••••"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="mx-auto h-12 w-44 text-center font-mono text-2xl tracking-[0.5em]"
              autoFocus
            />
            <div className="flex gap-2">
              <Button type="button" variant="ghost" className="flex-1" onClick={() => setPinModalTarget(null)}>
                Annulla
              </Button>
              <Button type="submit" className="flex-1" disabled={verifyingPin || !pinInput.trim()}>
                {verifyingPin ? 'Verifica...' : 'Sblocca'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <NfcAccessAlerts />
    </div>
  );
}
