import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Button } from '@core/components/ui/button';
import { authApi } from './api';

export function OnboardingPage() {
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleComplete = async () => {
    setSubmitting(true);
    try {
      await authApi.completeOnboarding(accepted);
      toast.success('Configurazione iniziale completata');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore completamento onboarding');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Configurazione Iniziale</CardTitle>
          <CardDescription>Accetta i Termini di Servizio e il DPA (Art. 28 GDPR) per attivare il tenant.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="mt-1"
            />
            <span>Dichiaro di aver letto e accettato i Termini di Servizio e l'Accordo sul Trattamento dei Dati (DPA).</span>
          </label>
          <Button onClick={() => void handleComplete()} disabled={!accepted || submitting} className="w-full">
            {submitting ? 'Attivazione...' : 'Completa Configurazione'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
