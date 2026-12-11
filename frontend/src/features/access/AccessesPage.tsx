import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DoorOpen, ShieldCheck, ShieldX } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { useRealtime } from '@core/ws/useRealtime';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { formatDateTime } from '@core/utils/format';
import { accessApi } from './api';

export function AccessesPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);

  useRealtime('/topic/realtime', (ev) => {
    if (ev.entity?.toUpperCase() === 'ACCESS') {
      void qc.invalidateQueries({ queryKey: ['accesses'] });
    }
  });

  const listQuery = useQuery({
    queryKey: ['accesses', page],
    queryFn: () => accessApi.list(page, 20),
  });

  const devicesQuery = useQuery({
    queryKey: ['accesses', 'devices'],
    queryFn: accessApi.listDevices,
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

  const rows = listQuery.data?.content ?? [];
  const totalPages = listQuery.data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Accessi &amp; Tornelli NFC</h1>
          <p className="text-sm text-muted-foreground">
            Monitoraggio varchi in tempo reale ({devicesQuery.data?.length ?? 0} dispositivi configurati)
          </p>
        </div>

        <Button onClick={() => openDoorMutation.mutate()} disabled={openDoorMutation.isPending}>
          <DoorOpen className="h-4 w-4" />
          Apri Varco
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Storico Ingressi</CardTitle>
          <CardDescription>Aggiornato automaticamente via WebSocket</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {rows.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 last:border-0 last:pb-0"
            >
              <div className="flex items-center gap-3">
                {item.granted ? (
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                ) : (
                  <ShieldX className="h-5 w-5 text-destructive" />
                )}
                <div>
                  {item.userId ? (
                    <Link to={`/clients/${item.userId}`} className="font-medium hover:underline">
                      {item.userFullName}
                    </Link>
                  ) : (
                    <span className="font-medium">{item.userFullName}</span>
                  )}
                  <div className="text-xs text-muted-foreground">
                    {formatDateTime(item.accessTime)} · Tag: {item.nfcTagUid ?? '—'}
                  </div>
                </div>
              </div>
              <Badge variant={item.granted ? 'success' : 'destructive'}>
                {item.granted ? 'Consentito' : item.denialReason ?? 'Negato'}
              </Badge>
            </div>
          ))}

          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">Nessun accesso registrato</p>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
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
