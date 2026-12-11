import { useState } from 'react';
import {
  CalendarClock,
  DoorOpen,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { httpClient } from '@core/api/httpClient';
import { triggerBlobDownload } from '@core/utils/format';

type ReportType =
  | 'SUBSCRIPTIONS_EXPIRED'
  | 'SUBSCRIPTIONS_STARTED'
  | 'CERTIFICATES_EXPIRING'
  | 'CERTIFICATES_VALID'
  | 'CERTIFICATES_MISSING'
  | 'CLIENTS'
  | 'ACCESSES'
  | 'VOUCHERS'
  | 'CLIENTS_DETAILED_EXCEL';

const DESCRIPTIONS: Record<ReportType, string> = {
  SUBSCRIPTIONS_EXPIRED:
    'Include gli abbonamenti la cui data di scadenza cade nel periodo selezionato.',
  SUBSCRIPTIONS_STARTED:
    'Include gli abbonamenti iniziati nel periodo selezionato.',
  CERTIFICATES_EXPIRING:
    'Include i certificati la cui data di scadenza cade nel periodo selezionato.',
  CERTIFICATES_VALID:
    'Elenca un certificato valido, il più recente, per ciascun cliente.',
  CERTIFICATES_MISSING:
    'Elenca i clienti che oggi non hanno alcun certificato valido, inclusi quelli con certificato scaduto.',
  CLIENTS:
    'Esporta l’anagrafica essenziale di tutti i clienti non eliminati.',
  ACCESSES:
    'Esporta tutti gli accessi consentiti e negati avvenuti nel periodo selezionato.',
  VOUCHERS:
    'Esporta tutti i voucher associati ai clienti con nome, codice, costo e validità.',
  CLIENTS_DETAILED_EXCEL:
    "Genera un file Excel (.xlsx) dettagliato con l'anagrafica completa, la quota associativa (comprensiva di importo pagato e date), l'abbonamento attivo/più recente e lo stato del certificato medico.",
};

const WITHOUT_PERIOD = new Set<ReportType>([
  'CERTIFICATES_VALID',
  'CERTIFICATES_MISSING',
  'CLIENTS',
  'VOUCHERS',
  'CLIENTS_DETAILED_EXCEL',
]);

export function ReportsPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [reportType, setReportType] = useState<ReportType>('SUBSCRIPTIONS_EXPIRED');
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [loadingKind, setLoadingKind] = useState<'csv' | 'pdf' | 'excel' | null>(null);

  const needsPeriod = !WITHOUT_PERIOD.has(reportType);

  async function downloadDetailedExcel() {
    setLoadingKind('excel');
    try {
      const blob = await httpClient.blob('/api/reports/clients-detailed/excel');
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      triggerBlobDownload(blob, `report_clienti_dettagliato_${stamp}.xlsx`);
      toast.success('File Excel generato e scaricato con successo');
    } catch {
      toast.error('Non è stato possibile generare il file Excel.');
    } finally {
      setLoadingKind(null);
    }
  }

  async function downloadStandardReport(format: 'csv' | 'pdf') {
    if (reportType === 'CLIENTS_DETAILED_EXCEL') {
      await downloadDetailedExcel();
      return;
    }
    if (needsPeriod && (!from || !to)) {
      toast.warning('Seleziona entrambe le date.');
      return;
    }
    if (needsPeriod && from > to) {
      toast.warning('La data iniziale non può superare quella finale.');
      return;
    }

    let url = `/api/reports/${format}?type=${encodeURIComponent(reportType)}`;
    if (needsPeriod) url += `&from=${from}&to=${to}`;

    setLoadingKind(format);
    try {
      const blob = await httpClient.blob(url);
      triggerBlobDownload(blob, `report_${reportType.toLowerCase()}.${format}`);
      toast.success(`Report ${format.toUpperCase()} generato con successo`);
    } catch {
      toast.error('Non è stato possibile generare il report.');
    } finally {
      setLoadingKind(null);
    }
  }

  return (
    <div className="app-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Report</h1>
          <p className="page-subtitle">
            Esporta report in CSV (predefinito), PDF ed elenchi dettagliati in Excel (XLSX)
          </p>
        </div>
        <div>
          <button
            type="button"
            disabled={loadingKind !== null}
            onClick={() => void downloadDetailedExcel()}
            className="btn-primary bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm border border-emerald-500/30"
          >
            <FileSpreadsheet className="w-4 h-4 text-white" />
            <span>
              {loadingKind === 'excel'
                ? 'Generazione Excel...'
                : 'Scarica Report Clienti Dettagliato (XLS)'}
            </span>
          </button>
        </div>
      </div>

      <div className="card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-foreground-muted mb-1.5">
              Tipo di report
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="input"
            >
              <optgroup label="Abbonamenti">
                <option value="SUBSCRIPTIONS_EXPIRED">
                  Abbonamenti scaduti nel periodo
                </option>
                <option value="SUBSCRIPTIONS_STARTED">
                  Abbonamenti attivati nel periodo
                </option>
              </optgroup>
              <optgroup label="Certificati medici">
                <option value="CERTIFICATES_EXPIRING">
                  Certificati con scadenza nel periodo
                </option>
                <option value="CERTIFICATES_VALID">
                  Clienti con certificato valido
                </option>
                <option value="CERTIFICATES_MISSING">
                  Clienti senza certificato valido
                </option>
              </optgroup>
              <optgroup label="Anagrafiche e accessi">
                <option value="CLIENTS">Elenco completo clienti</option>
                <option value="ACCESSES">Registro accessi nel periodo</option>
              </optgroup>
              <optgroup label="Voucher">
                <option value="VOUCHERS">Elenco voucher clienti</option>
              </optgroup>
              <optgroup label="Export Excel Dettagliato">
                <option value="CLIENTS_DETAILED_EXCEL">
                  Report Completo Clienti, Quota Associativa e Abbonamento (.xlsx)
                </option>
              </optgroup>
            </select>
          </div>

          {needsPeriod && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground-muted mb-1.5">
                  Dal
                </label>
                <input
                  type="date"
                  required
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground-muted mb-1.5">
                  Al
                </label>
                <input
                  type="date"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="input"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 rounded-lg border border-surface-border bg-background/60 p-3 text-sm text-foreground-muted">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
          <span>{DESCRIPTIONS[reportType]}</span>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {reportType !== 'CLIENTS_DETAILED_EXCEL' && (
            <button
              type="button"
              disabled={loadingKind !== null}
              onClick={() => void downloadStandardReport('pdf')}
              className="btn-secondary"
            >
              <FileText className="w-4 h-4" />
              {loadingKind === 'pdf' ? 'Generazione...' : 'Scarica PDF'}
            </button>
          )}
          <button
            type="button"
            disabled={loadingKind !== null}
            onClick={() => void downloadStandardReport('csv')}
            className="btn-primary"
          >
            {reportType === 'CLIENTS_DETAILED_EXCEL' ? (
              <>
                <FileSpreadsheet className="w-4 h-4" />
                {loadingKind === 'excel'
                  ? 'Generazione...'
                  : 'Scarica Excel (.xlsx)'}
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                {loadingKind === 'csv' ? 'Generazione...' : 'Scarica CSV'}
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4">
          <CalendarClock className="w-5 h-5 text-primary mb-3" />
          <h2 className="text-sm font-medium text-foreground">Scadenze</h2>
          <p className="text-xs text-foreground-muted mt-1">
            Controlla abbonamenti e certificati in qualsiasi intervallo.
          </p>
        </div>
        <div className="card p-4">
          <ShieldCheck className="w-5 h-5 text-emerald-400 mb-3" />
          <h2 className="text-sm font-medium text-foreground">Conformità</h2>
          <p className="text-xs text-foreground-muted mt-1">
            Individua subito chi ha o non ha un certificato valido.
          </p>
        </div>
        <div className="card p-4">
          <DoorOpen className="w-5 h-5 text-foreground-muted mb-3" />
          <h2 className="text-sm font-medium text-foreground">Operatività</h2>
          <p className="text-xs text-foreground-muted mt-1">
            Esporta clienti e registro degli accessi in modo ordinato.
          </p>
        </div>
      </div>
    </div>
  );
}
