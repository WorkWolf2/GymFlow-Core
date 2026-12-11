import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { BarChart3, Eye, EyeOff, ScanLine, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@core/auth/AuthContext';
import { ApiError } from '@core/api/httpClient';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { Button } from '@core/components/ui/button';
import { authApi } from './api';

const loginSchema = z.object({
  email: z.string().email('Inserisci un indirizzo email valido'),
  password: z.string().min(1, 'Inserisci la password'),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { isAuthenticated, user, refreshSession } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(user.mustChangePassword ? '/change-password' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  const onSubmit = async (values: LoginValues) => {
    try {
      await authApi.login(values);
      const session = await refreshSession();
      if (session?.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Credenziali non valide';
      toast.error(message);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="w-full max-w-4xl p-2 sm:p-4">
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border bg-card shadow-2xl lg:grid-cols-12">
          {/* Brand / Visual Panel */}
          <div className="relative flex flex-col justify-between overflow-hidden border-b bg-background-secondary p-6 sm:p-8 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 20% 15%, rgba(99, 102, 241, 0.18), transparent 60%), radial-gradient(circle at 85% 90%, rgba(99, 102, 241, 0.10), transparent 55%)',
              }}
            />

            <div className="relative z-10 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
                <img src="/images/logo.png" alt="GymFlow" className="h-6 w-6 object-contain" />
              </div>
              <div>
                <span className="block font-display text-lg font-bold leading-none tracking-tight text-foreground">
                  GymFlow
                </span>
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Manager Suite
                </span>
              </div>
            </div>

            <div className="relative z-10 my-8 hidden space-y-5 lg:block">
              <h2 className="font-display text-xl font-bold leading-snug tracking-tight text-foreground">
                Controllo operativo completo per la tua palestra.
              </h2>
              <div className="space-y-3 text-xs text-muted-foreground">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
                    <ScanLine className="h-3.5 w-3.5" />
                  </span>
                  <span>Accessi NFC &amp; tornelli in tempo reale</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                    <Wallet className="h-3.5 w-3.5" />
                  </span>
                  <span>Abbonamenti, pacchetti ingressi e ricevute</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-sky-500/20 bg-sky-500/10 text-sky-400">
                    <BarChart3 className="h-3.5 w-3.5" />
                  </span>
                  <span>Dashboard e reportistica finanziaria</span>
                </div>
              </div>
            </div>

            <p className="relative z-10 hidden text-[11px] text-muted-foreground/70 lg:block">
              Accesso riservato al personale autorizzato.
            </p>
          </div>

          {/* Form Panel */}
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="mb-6">
              <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Bentornato
              </h1>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                Inserisci le tue credenziali per accedere al pannello
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-medium text-muted-foreground">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  placeholder="admin@gymflow.com"
                  {...register('email')}
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs font-medium text-muted-foreground">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              <Button type="submit" className="mt-2 w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Accesso in corso...' : 'Accedi'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
