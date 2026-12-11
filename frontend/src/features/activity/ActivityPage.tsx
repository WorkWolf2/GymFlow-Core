import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, ChevronLeft, ChevronRight } from 'lucide-react';
import { httpClient } from '@core/api/httpClient';
import type { PageResponse } from '@features/dashboard/types';

interface AuditItem {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  staffUserName?: string | null;
  actorEmail?: string | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  USER_CREATED: 'ha creato un cliente',
  USER_UPDATED: 'ha aggiornato un cliente',
  USER_DELETED: 'ha eliminato un cliente',
  USER_AVATAR_UPDATED: 'ha aggiornato la foto cliente',
  USER_SIGNATURE_UPDATED: 'ha aggiornato una firma',
  USER_DOCUMENTS_UPDATED: 'ha aggiornato documenti cliente',
  CERTIFICATE_SAVED: 'ha aggiornato un certificato',
  PAYMENT_CREATED: 'ha registrato un incasso',
  PAYMENT_DELETED: 'ha eliminato un incasso',
  SUBSCRIPTION_CREATED: 'ha creato un abbonamento',
  SUBSCRIPTION_UPDATED: 'ha aggiornato un abbonamento',
  SUBSCRIPTION_DELETED: 'ha eliminato un abbonamento',
  STOP_AND_GO_APPLIED: 'ha applicato Stop & Go',
  NFC_TAG_ASSIGNED: 'ha assegnato un tag NFC',
  NFC_TAG_UNASSIGNED: 'ha rimosso un tag NFC',
  NFC_TAG_DEACTIVATED: 'ha disattivato un tag NFC',
  DOSSIER_PROFILE_SAVED: 'ha aggiornato un dossier',
  DOSSIER_PROGRESS_CREATED: 'ha aggiunto un progresso',
  DOSSIER_PROGRESS_UPDATED: 'ha aggiornato un progresso',
  DOSSIER_PROGRESS_DELETED: 'ha eliminato un progresso',
  DOSSIER_PROGRAM_CREATED: 'ha creato una scheda',
  DOSSIER_PROGRAM_DELETED: 'ha eliminato una scheda',
  DOSSIER_NOTE_CREATED: 'ha aggiunto una nota',
  DOSSIER_NOTE_UPDATED: 'ha aggiornato una nota',
  DOSSIER_NOTE_DELETED: 'ha eliminato una nota',
  DOSSIER_DOCUMENT_CREATED: 'ha aggiunto un documento',
  DOSSIER_DOCUMENT_DELETED: 'ha eliminato un documento',
  STAFF_USER_CREATED: 'ha creato un account',
  STAFF_USER_UPDATED: 'ha aggiornato un account',
  STAFF_USER_DELETED: 'ha eliminato un account',
};

export function ActivityPage() {
  const [page, setPage] = useState(0);
  const pageSize = 20;

  const query = useQuery({
    queryKey: ['activity', page],
    queryFn: () =>
      httpClient.get<PageResponse<AuditItem>>(
        `/api/activity?page=${page}&size=${pageSize}`,
      ),
  });

  const rows = query.data?.content ?? [];
  const totalElements = query.data?.totalElements ?? rows.length;
  const totalPages =
    query.data?.totalPages ??
    (totalElements > 0 ? Math.ceil(totalElements / pageSize) : 0);

  return (
    <div className="app-page">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Attività account</h1>
        <p className="text-sm text-foreground-muted mt-0.5">
          Cronologia delle operazioni effettuate dagli account della palestra.
        </p>
      </div>

      <div className="card overflow-hidden">
        {query.isLoading ? (
          <div className="p-6 text-sm text-foreground-muted">
            Caricamento attività...
          </div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-sm text-foreground-muted">
            Non sono ancora state registrate attività.
          </div>
        ) : (
          <div className="divide-y divide-surface-border">
            {rows.map((item) => {
              const date = item.createdAt
                ? new Date(item.createdAt).toLocaleString('it-IT')
                : 'Data non disponibile';
              const description =
                ACTION_LABELS[item.action] ??
                item.action.replace(/_/g, ' ').toLowerCase();
              const actor =
                item.staffUserName || item.actorEmail || 'Sistema';

              return (
                <div
                  key={item.id}
                  className="flex items-start gap-3 p-4 hover:bg-surface-hover/30 transition-colors"
                >
                  <div className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary border border-primary/20 shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-foreground">
                      <strong>{actor}</strong> {description}
                    </p>
                    <p className="mt-1 text-xs text-foreground-muted">
                      {item.entityType || 'Operazione'} · {date}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-surface-border px-6 py-3.5 bg-surface-hover/10 text-xs">
            <p className="text-foreground-muted tabular-nums">
              Pagina <strong>{page + 1}</strong> di{' '}
              <strong>{totalPages}</strong> ({totalElements} attività)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="btn-ghost text-xs px-3.5 py-1.5 min-h-8 rounded-lg border border-surface-border disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Precedente</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
                className="btn-ghost text-xs px-3.5 py-1.5 min-h-8 rounded-lg border border-surface-border disabled:opacity-30"
              >
                <span>Successiva</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
