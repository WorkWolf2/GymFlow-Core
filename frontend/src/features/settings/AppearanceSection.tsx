import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Palette, Save } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { settingsApi, type GymSettingsData } from './api';

const PRESET_COLORS = [
  { hex: '#6366f1', label: 'Indaco (Default)' },
  { hex: '#10b981', label: 'Smeraldo' },
  { hex: '#3b82f6', label: 'Blu' },
  { hex: '#f59e0b', label: 'Ambra' },
  { hex: '#ef4444', label: 'Rosso' },
  { hex: '#e8c84a', label: 'Oro' },
];

export function AppearanceSection({
  settings,
}: {
  settings?: GymSettingsData;
}) {
  const qc = useQueryClient();
  const [colorPicker, setColorPicker] = useState('#6366f1');
  const [colorHex, setColorHex] = useState('#6366F1');

  useEffect(() => {
    if (!settings) return;
    const raw = settings.publicBookingAccentColor ?? '';
    const valid = /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#6366f1';
    setColorPicker(valid.toLowerCase());
    setColorHex(valid.toUpperCase());
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: settingsApi.saveSettings,
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['settings', 'gym'] });
      toast.success(
        vars.publicBookingAccentColor === ''
          ? 'Colore predefinito ripristinato!'
          : 'Colore pagina prenotazioni salvato!',
      );
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Errore nel salvataggio del colore',
      );
    },
  });

  function syncColor(hex: string) {
    const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#6366f1';
    setColorPicker(clean.toLowerCase());
    setColorHex(clean.toUpperCase());
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = colorHex.trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      toast.error(
        'Inserisci un codice colore esadecimale valido (es. #6366F1)',
      );
      return;
    }
    saveMutation.mutate({ publicBookingAccentColor: trimmed });
  }

  function handleReset() {
    syncColor('#6366f1');
    saveMutation.mutate({ publicBookingAccentColor: '' });
  }

  const r = Number.parseInt(colorPicker.slice(1, 3), 16) || 99;
  const g = Number.parseInt(colorPicker.slice(3, 5), 16) || 102;
  const b = Number.parseInt(colorPicker.slice(5, 7), 16) || 241;
  const fg =
    (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#09090b' : '#ffffff';

  return (
    <section className="card p-6 space-y-5">
      <div className="flex items-center gap-3 border-b border-surface-border pb-4">
        <div className="p-2.5 bg-pink-500/10 text-pink-400 rounded-xl shrink-0">
          <Palette className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Aspetto del gestionale
          </h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            Personalizza il colore principale del gestionale. Se non modificato, resta il colore predefinito.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1.5">
              Colore Principale (HEX)
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                value={colorPicker}
                onChange={(e) => syncColor(e.target.value)}
                className="w-11 h-10 p-1 rounded-lg bg-background border border-surface-border cursor-pointer shrink-0"
              />
              <input
                type="text"
                maxLength={7}
                required
                value={colorHex}
                onChange={(e) => {
                  setColorHex(e.target.value);
                  if (/^#[0-9a-fA-F]{6}$/.test(e.target.value.trim())) {
                    setColorPicker(e.target.value.trim().toLowerCase());
                  }
                }}
                placeholder="#6366F1"
                className="input font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-foreground-muted mb-1.5">
              Anteprima Pulsante &amp; Selezione
            </span>
            <div className="flex items-center gap-3 p-2.5 rounded-lg bg-background border border-surface-border">
              <span
                className="px-2.5 py-1 rounded-full text-xs font-semibold"
                style={{
                  background: `rgba(${r}, ${g}, ${b}, 0.14)`,
                  color: colorPicker,
                }}
              >
                Oggi
              </span>
              <span
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors"
                style={{ backgroundColor: colorPicker, color: fg }}
              >
                Conferma Prenotazione
              </span>
            </div>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-foreground-muted mb-2">
            Colori rapidi
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {PRESET_COLORS.map((p) => (
              <button
                key={p.hex}
                type="button"
                onClick={() => syncColor(p.hex)}
                className={`w-7 h-7 rounded-full border-2 hover:scale-110 transition-transform cursor-pointer ${
                  colorPicker.toLowerCase() === p.hex.toLowerCase()
                    ? 'border-white scale-110'
                    : 'border-white/20'
                }`}
                style={{ backgroundColor: p.hex }}
                title={p.label}
              />
            ))}
          </div>
        </div>

        <div className="pt-4 flex items-center justify-end gap-3 border-t border-surface-border">
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={handleReset}
            className="btn-ghost"
          >
            Ripristina Default
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="btn-primary"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? 'Salvataggio...' : 'Salva Colore'}
          </button>
        </div>
      </form>
    </section>
  );
}
