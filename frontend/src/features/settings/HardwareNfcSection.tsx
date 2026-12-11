import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Cpu, Eye, EyeOff, Save } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { settingsApi, type GymSettingsData } from './api';

export function HardwareNfcSection({
  settings,
}: {
  settings?: GymSettingsData;
}) {
  const qc = useQueryClient();
  const [nfcEnabled, setNfcEnabled] = useState(false);
  const [nfcIp, setNfcIp] = useState('0.0.0.0');
  const [nfcPort, setNfcPort] = useState('2167');
  const [nfcRelaySeconds, setNfcRelaySeconds] = useState('3');
  const [bridgeApiKey, setBridgeApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const hasSavedBridgeKey = Boolean(settings?.bridgeApiKey);

  function resetFromSettings(s?: GymSettingsData) {
    if (!s) return;
    setNfcEnabled(Boolean(s.nfcEnabled));
    setNfcIp(s.nfcIp || '0.0.0.0');
    setNfcPort(String(s.nfcPort || 2167));
    setNfcRelaySeconds(String(s.nfcRelaySeconds || 3));
    setBridgeApiKey('');
  }

  useEffect(() => {
    resetFromSettings(settings);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: settingsApi.saveSettings,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'gym'] });
      toast.success('Impostazioni NFC salvate!');
      setBridgeApiKey('');
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Errore nel salvataggio NFC',
      );
    },
  });

  function generateBridgeKey() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
      '',
    );
    setBridgeApiKey(key);
    setShowKey(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload: Partial<GymSettingsData> = {
      nfcEnabled,
      nfcIp: nfcIp.trim(),
      nfcPort: Number.parseInt(nfcPort, 10) || 2167,
      nfcRelaySeconds: Number.parseInt(nfcRelaySeconds, 10) || 3,
    };
    const trimmedKey = bridgeApiKey.trim();
    if (trimmedKey) {
      payload.bridgeApiKey = trimmedKey;
    }
    saveMutation.mutate(payload);
  }

  return (
    <section className="card p-6 space-y-5">
      <div className="flex items-center gap-3 border-b border-surface-border pb-4">
        <div className="p-2.5 bg-sky-500/10 text-sky-400 rounded-xl shrink-0">
          <Cpu className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Hardware NFC Gateway
          </h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            Abilita e indirizza il gateway NFC per l&apos;accesso ai tornelli.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center p-3 rounded-lg bg-surface-hover/30 border border-surface-border">
          <label className="flex items-center cursor-pointer select-none">
            <input
              type="checkbox"
              checked={nfcEnabled}
              onChange={(e) => setNfcEnabled(e.target.checked)}
              className="rounded border-surface-border text-primary"
            />
            <span className="ml-2.5 text-sm font-medium text-foreground">
              Abilita Gateway NFC
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              IP Gateway / Lettore
            </label>
            <input
              type="text"
              required
              value={nfcIp}
              onChange={(e) => setNfcIp(e.target.value)}
              className="input"
              placeholder="192.168.1.100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Porta Gateway / Lettore
            </label>
            <input
              type="number"
              min={1}
              max={65535}
              required
              value={nfcPort}
              onChange={(e) => setNfcPort(e.target.value)}
              className="input"
              placeholder="2167"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Durata Relè (sec)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              required
              value={nfcRelaySeconds}
              onChange={(e) => setNfcRelaySeconds(e.target.value)}
              className="input"
              placeholder="3"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-medium text-foreground-muted">
              Chiave API Access Bridge (per palestra)
            </label>
            {hasSavedBridgeKey && (
              <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                Configurata
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showKey ? 'text' : 'password'}
                value={bridgeApiKey}
                onChange={(e) => setBridgeApiKey(e.target.value)}
                autoComplete="new-password"
                className="input pr-10 font-mono text-xs"
                placeholder="Lascia vuoto per usare la chiave globale o mantenere quella attuale"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={generateBridgeKey}
              className="btn-ghost text-xs whitespace-nowrap"
            >
              Genera
            </button>
          </div>
        </div>

        <div className="pt-4 flex items-center justify-end gap-3 border-t border-surface-border">
          <button
            type="button"
            onClick={() => resetFromSettings(settings)}
            className="btn-ghost"
          >
            Ripristina
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="btn-primary"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? 'Salvataggio...' : 'Salva NFC'}
          </button>
        </div>
      </form>
    </section>
  );
}
