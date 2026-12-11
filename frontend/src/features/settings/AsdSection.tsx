import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { settingsApi, type GymSettingsData } from './api';

export function AsdSection({ settings }: { settings?: GymSettingsData }) {
  const qc = useQueryClient();
  const [asdName, setAsdName] = useState('');
  const [asdLegalAddress, setAsdLegalAddress] = useState('');
  const [asdFiscalCode, setAsdFiscalCode] = useState('');
  const [asdVatNumber, setAsdVatNumber] = useState('');
  const [asdRasdNumber, setAsdRasdNumber] = useState('');
  const [asdAffiliation, setAsdAffiliation] = useState('');
  const [stopAndGoPrice, setStopAndGoPrice] = useState('9.90');
  const [receiptTaxNote, setReceiptTaxNote] = useState('');

  useEffect(() => {
    if (!settings) return;
    setAsdName(settings.asdName ?? '');
    setAsdLegalAddress(settings.asdLegalAddress ?? '');
    setAsdFiscalCode(settings.asdFiscalCode ?? '');
    setAsdVatNumber(settings.asdVatNumber ?? '');
    setAsdRasdNumber(settings.asdRasdNumber ?? '');
    setAsdAffiliation(settings.asdAffiliation ?? '');
    setStopAndGoPrice(
      settings.stopAndGoPrice !== null && settings.stopAndGoPrice !== undefined
        ? String(settings.stopAndGoPrice)
        : '9.90',
    );
    setReceiptTaxNote(settings.receiptTaxNote ?? '');
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: settingsApi.saveSettings,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'gym'] });
      toast.success('Dati ASD salvati con successo!');
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Errore nel salvataggio dati ASD',
      );
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const stopGoRaw = Number.parseFloat(stopAndGoPrice);
    saveMutation.mutate({
      asdName: asdName.trim(),
      asdLegalAddress: asdLegalAddress.trim(),
      asdFiscalCode: asdFiscalCode.trim().toUpperCase(),
      asdVatNumber: asdVatNumber.trim(),
      asdRasdNumber: asdRasdNumber.trim(),
      asdAffiliation: asdAffiliation.trim(),
      stopAndGoPrice:
        !Number.isNaN(stopGoRaw) && stopGoRaw >= 0 ? stopGoRaw : 9.9,
      receiptTaxNote: receiptTaxNote.trim(),
    });
  }

  return (
    <section className="card p-6 space-y-5">
      <div className="flex items-center gap-3 border-b border-surface-border pb-4">
        <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl shrink-0">
          <Building2 className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Dati Associazione Sportiva Dilettantistica (ASD) &amp; Ricevute
          </h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            Configura i dati fiscali dell&apos;ASD riportati nelle ricevute di pagamento emesse per gli associati.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Denominazione Completa ASD *
            </label>
            <input
              type="text"
              required
              value={asdName}
              onChange={(e) => setAsdName(e.target.value)}
              className="input"
              placeholder="es. ASD GymFlow Sport & Fitness"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Sede Legale Completa *
            </label>
            <input
              type="text"
              required
              value={asdLegalAddress}
              onChange={(e) => setAsdLegalAddress(e.target.value)}
              className="input"
              placeholder="es. Via Roma 123, 00100 Roma (RM)"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Codice Fiscale ASD *
            </label>
            <input
              type="text"
              required
              value={asdFiscalCode}
              onChange={(e) => setAsdFiscalCode(e.target.value)}
              className="input uppercase"
              placeholder="es. 97865430582"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Partita IVA (se presente)
            </label>
            <input
              type="text"
              value={asdVatNumber}
              onChange={(e) => setAsdVatNumber(e.target.value)}
              className="input"
              placeholder="es. 01234567890 (opzionale)"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Numero Iscrizione Registro RASD
            </label>
            <input
              type="text"
              value={asdRasdNumber}
              onChange={(e) => setAsdRasdNumber(e.target.value)}
              className="input"
              placeholder="es. 123456"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Affiliazione (EPS / FSN / CONI)
            </label>
            <input
              type="text"
              value={asdAffiliation}
              onChange={(e) => setAsdAffiliation(e.target.value)}
              className="input"
              placeholder="es. Affiliata a CSEN / FIPE"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Tariffa Stop &amp; Go (€)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={stopAndGoPrice}
              onChange={(e) => setStopAndGoPrice(e.target.value)}
              className="input"
              placeholder="9.90"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-foreground-muted mb-1">
              Dicitura / Clausola Fiscale Ricevuta
            </label>
            <textarea
              rows={2}
              value={receiptTaxNote}
              onChange={(e) => setReceiptTaxNote(e.target.value)}
              className="input text-xs resize-none"
              placeholder="Operazione istituzionale non soggetta ad IVA ai sensi dell'art. 4, comma 4, D.P.R. 633/1972 e dell'art. 148, comma 3, TUIR (D.P.R. 917/1986)."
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
            {saveMutation.isPending ? 'Salvataggio...' : 'Salva Dati ASD'}
          </button>
        </div>
      </form>
    </section>
  );
}
