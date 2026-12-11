import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Lock, Save } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { settingsApi, type GymSettingsData } from './api';

export function SecurityPinSection({
  settings,
}: {
  settings?: GymSettingsData;
}) {
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(false);
  const [pinCode, setPinCode] = useState('');
  const [showPin, setShowPin] = useState(false);

  const hasSavedPin = Boolean(settings?.hasPin || settings?.pinCode);

  useEffect(() => {
    if (!settings) return;
    setEnabled(Boolean(settings.pinEnabled));
    setPinCode('');
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: settingsApi.saveSettings,
    onSuccess: () => {
      sessionStorage.removeItem('gymflow_pin_unlocked_dashboard');
      sessionStorage.removeItem('gymflow_pin_unlocked_payments');
      sessionStorage.removeItem('gymflow_pin_unlocked_settings');
      void qc.invalidateQueries({ queryKey: ['settings', 'gym'] });
      toast.success('Impostazioni PIN aggiornate!');
      setPinCode('');
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Errore nel salvataggio impostazioni PIN',
      );
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = pinCode.trim();
    if (enabled && trimmed && !/^\d{4}$/.test(trimmed)) {
      toast.warning('Il PIN deve essere esattamente di 4 cifre numeriche');
      return;
    }
    if (enabled && !trimmed && !hasSavedPin) {
      toast.warning(
        'Inserisci un PIN numerico a 4 cifre per abilitare la protezione',
      );
      return;
    }
    const payload: Partial<GymSettingsData> = { pinEnabled: enabled };
    if (trimmed) payload.pinCode = trimmed;
    saveMutation.mutate(payload);
  }

  return (
    <section className="card p-6 space-y-5">
      <div className="flex items-center gap-3 border-b border-surface-border pb-4">
        <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-xl shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Protezione PIN (Dashboard, Incassi &amp; Impostazioni)
          </h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            Richiedi un PIN numerico a 4 cifre per accedere alla Dashboard, agli Incassi o alle Impostazioni.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center p-3 rounded-lg bg-surface-hover/30 border border-surface-border">
          <label className="flex items-center cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-surface-border text-primary"
            />
            <span className="ml-2.5 text-sm font-medium text-foreground">
              Abilita protezione con PIN
            </span>
          </label>
        </div>

        {enabled && (
          <div className="space-y-3 max-w-xs">
            <div className="flex items-center justify-between">
              <label
                className="block text-xs font-medium text-foreground-muted"
                htmlFor="pin-code"
              >
                PIN Numerico (4 cifre)
              </label>
              {hasSavedPin && (
                <span className="text-[11px] font-medium text-emerald-400">
                  ✓ PIN configurato
                </span>
              )}
            </div>

            <div className="relative">
              <input
                id="pin-code"
                type={showPin ? 'text' : 'password'}
                maxLength={4}
                inputMode="numeric"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                className="input tracking-widest text-center text-lg font-mono pr-10"
                placeholder={hasSavedPin ? '••••' : 'es. 0707'}
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
              >
                {showPin ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            <p className="text-[11px] text-foreground-muted">
              {hasSavedPin
                ? 'PIN configurato. Lascia vuoto per mantenerlo invariato, o inserisci un nuovo PIN a 4 cifre.'
                : 'Inserisci un PIN a 4 cifre (es. 0707).'}
            </p>
          </div>
        )}

        <div className="pt-4 flex items-center justify-end gap-3 border-t border-surface-border">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="btn-primary"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? 'Salvataggio...' : 'Salva PIN'}
          </button>
        </div>
      </form>
    </section>
  );
}
