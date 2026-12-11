import { useQuery } from '@tanstack/react-query';
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, Building2, Layers, LogOut } from 'lucide-react';
import { cn } from '@core/utils/cn';
import { Button } from '@core/components/ui/button';
import { platformApi } from './api';

const PLATFORM_NAV = [
  { label: 'Tenant', to: '/platform/tenants', icon: Building2 },
  { label: 'Piani', to: '/platform/plans', icon: Layers },
  { label: 'Utilizzo', to: '/platform/usage', icon: BarChart3 },
];

export function PlatformLayout() {
  const navigate = useNavigate();
  const meQuery = useQuery({
    queryKey: ['platform', 'me'],
    queryFn: platformApi.me,
    retry: false,
  });

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return <Navigate to="/platform/login" replace />;
  }

  const handleLogout = async () => {
    await platformApi.logout();
    navigate('/platform/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="flex w-60 flex-col justify-between border-r bg-card p-4">
        <div className="space-y-6">
          <div className="px-2 text-lg font-bold text-primary">GymFlow Platform</div>
          <nav className="space-y-1">
            {PLATFORM_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t pt-4">
          <div className="truncate px-2 text-xs text-muted-foreground">{meQuery.data.email}</div>
          <Button variant="outline" size="sm" className="w-full justify-start" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            Esci
          </Button>
        </div>
      </aside>

      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  );
}
