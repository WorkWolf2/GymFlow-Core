import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ExternalLink, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@core/auth/AuthContext';
import { useRealtime } from '@core/ws/useRealtime';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { formatDate } from '@core/utils/format';
import { bookingsApi } from './api';

export function ReservationsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));

  useRealtime('/topic/realtime', (ev) => {
    if (ev.entity?.toUpperCase() === 'RESERVATION') {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    }
  });

  const weekQuery = useQuery({
    queryKey: ['reservations', 'week', startDate],
    queryFn: () => bookingsApi.getWeek(startDate),
  });

  const deleteMutation = useMutation({
    mutationFn: bookingsApi.deleteReservation,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Prenotazione cancellata');
    },
  });

  const entries = Object.entries(weekQuery.data?.slots ?? {}).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Prenotazioni</h1>
          <p className="text-sm text-muted-foreground">
            {weekQuery.data
              ? `${weekQuery.data.totalReservations} prenotazioni (${formatDate(weekQuery.data.startDate)} - ${formatDate(weekQuery.data.endDate)})`
              : 'Calendario settimanale slot'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-auto"
          />
          {user?.gymSlug && (
            <Button variant="outline" size="sm" asChild>
              <a href={`/prenota/${user.gymSlug}`} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
                Pagina Pubblica
              </a>
            </Button>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-center text-muted-foreground">
            <CalendarDays className="mb-2 h-8 w-8" />
            <p className="text-sm">Nessuna prenotazione nella settimana selezionata</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {entries.map(([slotKey, list]) => {
            const [datePart, timePart] = slotKey.split('_');
            return (
              <Card key={slotKey}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span>
                      {formatDate(datePart)} · {timePart}
                    </span>
                    <Badge>{list.length}</Badge>
                  </CardTitle>
                  <CardDescription>Iscritti allo slot</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {list.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-md border p-2 text-sm"
                    >
                      <div className="truncate">
                        <div className="font-medium">{r.userFullName}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.userPhone ?? '—'} {r.isGuest ? '· Ospite' : ''}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteMutation.mutate(r.id)}
                        aria-label="Cancella prenotazione"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
