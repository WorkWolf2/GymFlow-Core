import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Lock, ShieldAlert } from 'lucide-react';
import { useAuth } from '@core/auth/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Button } from '@core/components/ui/button';

export function SuspendedPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 rounded-full bg-destructive/15 p-3 text-destructive">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <CardTitle>Palestra Sospesa</CardTitle>
          <CardDescription>L'accesso a questo tenant è temporaneamente sospeso. Contatta il supporto.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            onClick={() => void logout().then(() => navigate('/login'))}
          >
            Torna al Login
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export function LicenseExpiredPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 rounded-full bg-amber-500/15 p-3 text-amber-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <CardTitle>Licenza Scaduta</CardTitle>
          <CardDescription>
            Il piano attivo ({user?.planName ?? 'Base'}) risulta scaduto. Rinnova la licenza per riprendere l'operatività.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => void logout().then(() => navigate('/login'))}>
            Esci
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export function FeatureLockedPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state as { featureKey?: string; featureName?: string } | null) ?? {};

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 rounded-full bg-primary/15 p-3 text-primary">
            <Lock className="h-6 w-6" />
          </div>
          <CardTitle>{state.featureName ?? 'Funzionalità non inclusa'}</CardTitle>
          <CardDescription>
            Questa sezione non è inclusa nel piano attuale ({user?.planName ?? 'Base'}).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => navigate('/dashboard')}>Torna alla Dashboard</Button>
        </CardContent>
      </Card>
    </div>
  );
}
