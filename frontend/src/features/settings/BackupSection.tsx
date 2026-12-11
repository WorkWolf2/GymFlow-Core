import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Database, Download, FileArchive, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { settingsApi } from './api';

export function BackupSection() {
  const [downloading, setDownloading] = useState(false);

  const backupQuery = useQuery({
    queryKey: ['settings', 'backup-status'],
    queryFn: settingsApi.getBackupStatus,
  });

  async function handleDownloadBackup() {
    setDownloading(true);
    try {
      const { blob, filename } = await settingsApi.createAndDownloadBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Backup creato e scaricato!');
      void backupQuery.refetch();
    } catch (err) {
      toast.error(
        `Errore backup: ${err instanceof Error ? err.message : 'Operazione fallita'}`,
      );
    } finally {
      setDownloading(false);
    }
  }

  const data = backupQuery.data;
  const backups = data?.backups ?? [];

  return (
    <section className="card p-6 space-y-5">
      <div className="flex items-center gap-3 border-b border-surface-border pb-4">
        <div className="p-2.5 bg-teal-500/10 text-teal-400 rounded-xl shrink-0">
          <Database className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Backup Database
          </h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            Crea un backup manuale del database e scaricalo sul tuo computer.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-hover/30 border border-surface-border rounded-lg p-3.5">
          <p className="text-[10px] font-semibold text-foreground-muted uppercase tracking-wider">
            Stato
          </p>
          <p
            className={`text-sm font-semibold mt-1 ${
              backupQuery.isError
                ? 'text-red-400'
                : data?.enabled
                  ? 'text-emerald-400'
                  : 'text-red-400'
            }`}
          >
            {backupQuery.isLoading
              ? '—'
              : backupQuery.isError
                ? 'Errore'
                : data?.enabled
                  ? 'Attivo'
                  : 'Disattivato'}
          </p>
        </div>

        <div className="bg-surface-hover/30 border border-surface-border rounded-lg p-3.5">
          <p className="text-[10px] font-semibold text-foreground-muted uppercase tracking-wider">
            Backup Salvati
          </p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {data ? `${data.count ?? 0} / ${data.maxFiles ?? 10}` : '—'}
          </p>
        </div>

        <div className="bg-surface-hover/30 border border-surface-border rounded-lg p-3.5">
          <p className="text-[10px] font-semibold text-foreground-muted uppercase tracking-wider">
            Ultimo Backup
          </p>
          <p className="text-sm font-semibold text-foreground mt-1">
            {backups.length > 0 && backups[0]
              ? new Date(backups[0].lastModified).toLocaleString('it-IT')
              : data
                ? 'Nessuno'
                : '—'}
          </p>
        </div>
      </div>

      {backups.length > 0 && (
        <div>
          <p className="text-xs font-medium text-foreground-muted mb-2">
            Backup esistenti:
          </p>
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {backups.map((b) => (
              <div
                key={b.name}
                className="flex items-center justify-between bg-surface-hover/20 border border-surface-border rounded-lg px-3 py-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileArchive className="w-3.5 h-3.5 text-foreground-muted shrink-0" />
                  <span className="text-xs text-foreground font-mono truncate">
                    {b.name}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[10px] text-foreground-muted">
                    {(b.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                  <span className="text-[10px] text-foreground-subtle">
                    {new Date(b.lastModified).toLocaleString('it-IT')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-surface-border">
        <button
          type="button"
          onClick={() => void backupQuery.refetch()}
          className="btn-ghost text-xs"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${backupQuery.isFetching ? 'animate-spin' : ''}`}
          />
          Aggiorna stato
        </button>

        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownloadBackup()}
          className="btn-primary"
        >
          <Download className="w-4 h-4" />
          {downloading ? 'Creazione backup...' : 'Crea e Scarica Backup'}
        </button>
      </div>
    </section>
  );
}
