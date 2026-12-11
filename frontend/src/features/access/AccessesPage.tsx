import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, CheckCircle2, DoorOpen, Scan, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { httpClient, ApiError } from '@core/api/httpClient';
import { useRealtime } from '@core/ws/useRealtime';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Input } from '@core/components/ui/input';
import { formatDateTime } from '@core/utils/format';
import { accessApi } from './api';

const DENIAL_LABELS: Record<string, string> = {
  TAG_UNKNOWN: 'Tag sconosciuto',
  NO_USER: 'Tag non assegnato',
  USER_INACTIVE: 'Utente inattivo',
  NO_ACTIVE_SUBSCRIPTION: 'Abbonamento assente',
  NO_ACTIVE_INSURANCE: 'Quota Associativa assente',
  CERT_EXPIRED: 'Certificato scaduto',
  CERT_MISSING: 'Certificato assente',
};

function denialText(reason?: string | null): string {
  if (!reason) return 'Negato';
  return DENIAL_LABELS[reason] ?? reason;
}

export function AccessesPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [manualId, setManualId] = useState('');

  useRealtime('/topic/realtime', (ev) => {
    if (ev.entity?.toUpperCase() === 'ACCESS') {
      void qc.invalidateQueries({ queryKey: ['accesses'] });
    }
  });

  const listQuery = useQuery({
    queryKey: ['accesses', page],
    queryFn: () => accessApi.list(page, 20),
  });

  const statsQuery = useQuery({
    queryKey: ['accesses', 'stats'],
    queryFn: accessApi.getStats,
  });

  const openDoorMutation = useMutation({
    mutationFn: accessApi.openDoor,
    onSuccess: (res) => {
      toast[res.sent ? 'success' : 'warning'](
        res.sent ? 'Comando apertura varco inviato' : 'Nessun varco connesso',
      );
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore apertura varco'),
  });

  const validateMutation = useMutation({
    mutationFn: (accessId: string) =>
      httpClient.post(`/api/accesses/validate?accessId=${encodeURIComponent(accessId)}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['accesses'] });
      toast.success('Convalida registrata');
      setManualId('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Accesso negato o codice non valido'),
  });

  const rows = listQuery.data?.content ?? [];
  const totalPages = listQuery.data?.totalPages ?? 1;
  const stats = statsQuery.data as
    | { accessesToday?: number; deniedToday?: number; todayGranted?: number; todayDenied?: number }
    | undefined;

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Registro Accessi</h1>
          <p className="page-subtitle">Storico degli ingressi al tornello e varchi</p>
        </div>

        <Button onClick={() => openDoorMutation.mutate()} disabled={openDoorMutation.isPending}>
          <DoorOpen className="h-4 w-4" />
          <span>Apri varco manuale</span>
        </Button>
      </div>

      {/* 3 KPI/Action Cards matching accesses.html */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        <div className="card flex flex-col justify-between p-4 transition-colors hover:border-emerald-500/30 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Accessi autorizzati oggi</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="stat-value text-emerald-400">
              {Number(stats?.accessesToday ?? stats?.todayGranted ?? 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-foreground-subtle">Ingressi validati</p>
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 transition-colors hover:border-danger/30 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Accessi negati oggi</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-danger/20 bg-danger/10 text-danger">
              <ShieldAlert className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <p className="stat-value text-danger">
              {Number(stats?.deniedToday ?? stats?.todayDenied ?? 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-foreground-subtle">Respinte o non autorizzate</p>
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 sm:col-span-2 sm:p-5 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="stat-label">Convalida manuale rapida</span>
            <Scan className="h-4 w-4 text-primary" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualId.trim()) validateMutation.mutate(manualId.trim());
            }}
            className="mt-2 flex gap-2"
          >
            <Input
              value={manualId}
              onChange={(e) => setManualId(e.target.value)}
              placeholder="ID cliente o Tag NFC..."
              className="!min-h-9 h-9 font-mono text-xs sm:text-sm"
              required
            />
            <Button type="submit" size="sm" className="shrink-0" disabled={validateMutation.isPending}>
              <BadgeCheck className="h-3.5 w-3.5" />
              <span>Valida</span>
            </Button>
          </form>
        </div>
      </div>

      {/* Accesses list card */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-4 border-b border-surface-border bg-surface-hover/20 px-6 py-3.5 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle select-none">
          <div className="flex-1">Cliente</div>
          <div className="hidden flex-1 sm:block">Codice accesso</div>
          <div className="hidden flex-1 md:block">Dispositivo</div>
          <div className="flex-1">Esito</div>
          <div className="flex-1 text-right">Ora</div>
        </div>
        <div className="divide-y divide-surface-border">
          {rows.map((item) => (
            <div key={item.id} className="flex items-center gap-4 px-6 py-3.5 text-sm hover:bg-surface-hover/40">
              <div className="min-w-0 flex-1 truncate font-medium">
                {item.userId ? (
                  <Link to={`/clients/${item.userId}`} className="hover:underline">
                    {item.userFullName}
                  </Link>
                ) : (
                  item.userFullName
                )}
              </div>
              <div className="hidden flex-1 font-mono text-xs text-foreground-muted sm:block">
                {item.clientCode && String(item.nfcTagUid) === String(item.clientCode)
                  ? `ID #${item.clientCode}`
                  : item.nfcTagUid
                    ? `NFC ${item.nfcTagUid}`
                    : item.clientCode
                      ? `ID #${item.clientCode}`
                      : '—'}
              </div>
              <div className="hidden flex-1 text-xs text-foreground-muted md:block">
                {item.deviceId ?? 'Manuale'}
              </div>
              <div className="flex-1">
                <Badge variant={item.granted ? 'success' : 'destructive'}>
                  {item.granted ? 'Concesso' : denialText(item.denialReason)}
                </Badge>
              </div>
              <div className="flex-1 text-right text-xs tabular-nums text-foreground-muted">
                {formatDateTime(item.accessTime)}
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-foreground-subtle">Nessun accesso registrato</p>
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-foreground-muted">
          <span>
            Pagina {page + 1} di {totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Precedente
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              Successiva
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
