import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Info, Save, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { settingsApi, type GymSettingsData } from './api';

export function GdprSection({ settings }: { settings?: GymSettingsData }) {
  const qc = useQueryClient();
  const [dpoEmail, setDpoEmail] = useState('');
  const [retentionDays, setRetentionDays] = useState('365');
  const [termsText, setTermsText] = useState('');
  const [privacyPolicy, setPrivacyPolicy] = useState('');

  useEffect(() => {
    if (!settings) return;
    setDpoEmail(settings.gdprDpoEmail ?? '');
    setRetentionDays(
      settings.gdprRetentionDays !== null &&
        settings.gdprRetentionDays !== undefined
        ? String(settings.gdprRetentionDays)
        : '365',
    );
    setTermsText(settings.gdprTermsText ?? '');
    setPrivacyPolicy(settings.gdprPrivacyPolicy ?? '');
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: settingsApi.saveSettings,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'gym'] });
      toast.success('Impostazioni Termini & GDPR salvate con successo!');
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Errore nel salvataggio impostazioni GDPR',
      );
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number.parseInt(retentionDays, 10);
    if (Number.isNaN(parsed) || parsed < 30 || parsed > 3650) {
      toast.warning(
        'I giorni di conservazione devono essere compresi tra 30 e 3650',
      );
      return;
    }
    saveMutation.mutate({
      gdprDpoEmail: dpoEmail.trim(),
      gdprRetentionDays: parsed,
      gdprTermsText: termsText.trim(),
      gdprPrivacyPolicy: privacyPolicy.trim(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Card 1 */}
      <section className="card p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-surface-border pb-4">
          <div className="p-2.5 bg-cyan-500/10 text-cyan-400 rounded-xl shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Conservazione Dati &amp; Contatto Privacy (GDPR)
            </h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Configura il contatto del responsabile privacy e le regole di conservazione automatica dei dati personali.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Email DPO / Contatto Privacy
            </label>
            <input
              type="email"
              value={dpoEmail}
              onChange={(e) => setDpoEmail(e.target.value)}
              className="input"
              placeholder="privacy@palestra.it"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Giorni Conservazione Dati (Retention)
            </label>
            <input
              type="number"
              min={30}
              max={3650}
              required
              value={retentionDays}
              onChange={(e) => setRetentionDays(e.target.value)}
              className="input"
              placeholder="365"
            />
            <p className="text-[11px] text-foreground-muted mt-1">
              Gli iscritti eliminati (soft-delete) vengono anonimizzati automaticamente dopo N giorni, preservando le ricevute fiscali come richiesto dalla legge.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25 flex items-start gap-3 text-xs text-foreground-muted">
          <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-foreground">
              Portabilità Dati &amp; Anonimizzazione Automatica Attive
            </p>
            <p className="mt-0.5">
              È disponibile l&apos;esportazione completa dei dati dell&apos;iscritto in formato portabile (
              <code className="text-[11px] text-cyan-400">
                GET /api/users/{'{id}'}/export
              </code>
              ) e il job automatico di anonimizzazione al termine del periodo di conservazione.
            </p>
          </div>
        </div>
      </section>

      {/* Card 2 */}
      <section className="card p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-surface-border pb-4">
          <div className="p-2.5 bg-cyan-500/10 text-cyan-400 rounded-xl shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Termini di Servizio &amp; Informativa GDPR
            </h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Testi legali mostrati agli iscritti e nella pagina pubblica di prenotazione.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Termini di Servizio
            </label>
            <textarea
              rows={6}
              value={termsText}
              onChange={(e) => setTermsText(e.target.value)}
              className="input text-xs resize-y"
              placeholder="Inserisci i Termini e Condizioni di utilizzo dei servizi della palestra (es. regolamento interno, prenotazioni, cancellazioni, norme di accesso e sicurezza)..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Informativa Privacy (Art. 13 GDPR)
            </label>
            <textarea
              rows={6}
              value={privacyPolicy}
              onChange={(e) => setPrivacyPolicy(e.target.value)}
              className="input text-xs resize-y"
              placeholder="Inserisci l'informativa sul trattamento dei dati personali ai sensi del Regolamento UE 2016/679 (finalità, base giuridica, tempi di conservazione, diritti dell'interessato e contatti del Titolare)..."
            />
          </div>
        </div>

        <div className="pt-4 flex items-center justify-end gap-3 border-t border-surface-border">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="btn-primary"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? 'Salvataggio...' : 'Salva Termini & GDPR'}
          </button>
        </div>
      </section>
    </form>
  );
}
