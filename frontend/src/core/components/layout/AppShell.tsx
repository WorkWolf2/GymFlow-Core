import React, { useState } from 'react';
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
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <span className="text-lg font-bold tracking-tight text-primary">{brandName}</span>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        <nav className="space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={(e) => handleNavClick(e, item)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.pinProtected && user?.pinRequired && !pinUnlocked && (
                  <Lock className="h-3.5 w-3.5 opacity-60" />
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t pt-4">
        <div className="px-2 text-xs text-muted-foreground">
          <div className="truncate font-medium text-foreground">{user?.fullName || user?.email}</div>
          <div className="truncate">
            {user?.role} · Piano {user?.planName}
          </div>
        </div>
        <Button variant="outline" size="sm" className="w-full justify-start" onClick={() => void handleLogout()}>
          <LogOut className="h-4 w-4" />
          Esci
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r bg-card lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 border-r bg-card">{sidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-card px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}>
              <Menu className="h-5 w-5" />
            </Button>
            {user && user.gyms.length > 1 ? (
              <select
                value={user.gymId}
                onChange={(e) => void switchTenant(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-sm"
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

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      {/* PIN Lock Modal */}
      <Dialog open={Boolean(pinModalTarget)} onOpenChange={(open) => !open && setPinModalTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Area protetta da PIN</DialogTitle>
            <DialogDescription>Inserisci il PIN amministratore per accedere a questa sezione.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleVerifyPin(e)} className="space-y-4">
            <Input
              type="password"
              inputMode="numeric"
              placeholder="PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPinModalTarget(null)}>
                Annulla
              </Button>
              <Button type="submit" disabled={verifyingPin || !pinInput.trim()}>
                {verifyingPin ? 'Verifica...' : 'Sblocca'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
