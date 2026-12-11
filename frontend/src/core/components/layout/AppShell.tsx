import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Lock, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@core/auth/AuthContext';
import { useTheme } from '@core/theme/ThemeProvider';
import { httpClient } from '@core/api/httpClient';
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
  const [pinModalTarget, setPinModalTarget] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [verifyingPin, setVerifyingPin] = useState(false);

  const visibleNav = navItems.filter((item) => {
    if (item.permission && !hasPermission(item.permission)) return false;
    if (item.featureKey && !hasFeature(item.featureKey)) return false;
    return true;
  });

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
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10">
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
            <span className="text-[11px] leading-tight text-muted-foreground">{brandName} Manager</span>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)}>
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Navigation */}
      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3" aria-label="Navigazione principale">
        {groupedNav.map(([group, items]) => (
          <div key={group || 'default'} className="space-y-1">
            {group && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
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
                      'flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150',
                      isActive
                        ? 'border border-primary/30 bg-primary/15 font-semibold text-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent/80 hover:text-foreground',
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
        <div className="px-2 text-xs text-muted-foreground">
          <div className="truncate font-medium text-foreground">{user?.fullName || user?.email}</div>
          <div className="truncate text-[11px]">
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
      <aside className="hidden w-64 shrink-0 border-r bg-background-secondary lg:block">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 border-r bg-background-secondary">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between border-b bg-background-secondary/80 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            {user && user.gyms.length > 1 ? (
              <select
                value={user.gymId}
                onChange={(e) => void switchTenant(e.target.value)}
                className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-medium"
                aria-label="Seleziona sede"
              >
                {user.gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm font-semibold">{user?.gymName}</span>
            )}
          </div>

          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Cambia tema">
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-5 lg:p-6">
          <div className="mx-auto w-full max-w-[1600px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* PIN Lock Modal */}
      <Dialog open={Boolean(pinModalTarget)} onOpenChange={(open) => !open && setPinModalTarget(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogHeader className="items-center text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
              <Lock className="h-6 w-6" />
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
    </div>
  );
}
