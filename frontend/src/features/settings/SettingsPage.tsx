import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { httpClient, ApiError } from '@core/api/httpClient';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';

export function SettingsPage() {
  const qc = useQueryClient();
  const [asdName, setAsdName] = useState('');
  const [asdAddress, setAsdAddress] = useState('');
  const [accentColor, setAccentColor] = useState('#6366f1');
  const [pinEnabled, setPinEnabled] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['gym-settings'],
    queryFn: () => httpClient.get<Record<string, unknown>>('/api/gym/settings'),
  });

  useEffect(() => {
    const d = settingsQuery.data;
    if (!d) return;
    if (typeof d.asdName === 'string') setAsdName(d.asdName);
    if (typeof d.asdLegalAddress === 'string') setAsdAddress(d.asdLegalAddress);
    if (typeof d.publicBookingAccentColor === 'string') setAccentColor(d.publicBookingAccentColor);
    setPinEnabled(Boolean(d.pinEnabled));
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      httpClient.post('/api/gym/settings', {
        ...(settingsQuery.data ?? {}),
        asdName,
        asdLegalAddress: asdAddress,
        publicBookingAccentColor: accentColor,
        pinEnabled,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['gym-settings'] });
      toast.success('Impostazioni salvate');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5 lg:space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Impostazioni Palestra</h1>
          <p className="page-subtitle">Configurazione ASD, branding prenotazioni e sicurezza</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Dati Generali &amp; Branding</CardTitle>
          <CardDescription>Applicati a ricevute ASD e pagina pubblica /prenota</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Denominazione ASD / Palestra</Label>
              <Input value={asdName} onChange={(e) => setAsdName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Sede Legale</Label>
              <Input value={asdAddress} onChange={(e) => setAsdAddress(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Colore Accento Prenotazioni Pubbliche</Label>
              <div className="flex items-center gap-3">
                <Input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-9 w-16 p-1"
                />
                <span className="font-mono text-xs text-muted-foreground">{accentColor}</span>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pinEnabled}
                onChange={(e) => setPinEnabled(e.target.checked)}
              />
              <span>Abilita blocco PIN per aree sensibili (Dashboard, Incassi, Impostazioni)</span>
            </label>

            <Button type="submit" disabled={saveMutation.isPending}>
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? 'Salvataggio...' : 'Salva Impostazioni'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
