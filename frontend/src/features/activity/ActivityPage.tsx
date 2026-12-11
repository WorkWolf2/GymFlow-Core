import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { httpClient } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@core/components/ui/card';
import { formatDateTime, triggerBlobDownload } from '@core/utils/format';
import type { PageResponse } from '@features/dashboard/types';

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorEmail?: string | null;
  createdAt: string;
}

export function ActivityPage() {
  const [page, setPage] = useState(0);

  const query = useQuery({
    queryKey: ['activity', page],
    queryFn: () => httpClient.get<PageResponse<AuditItem>>(`/api/activity?page=${page}&size=20`),
  });

  const handleExport = async () => {
    try {
      const blob = await httpClient.blob('/api/activity/export');
      triggerBlobDownload(blob, 'audit-log.csv');
    } catch {
      toast.error('Errore esportazione log');
    }
  };

  const rows = query.data?.content ?? [];
  const totalPages = query.data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Attività &amp; Audit</h1>
          <p className="text-sm text-muted-foreground">Registro eventi di sistema e sicurezza</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void handleExport()}>
          <Download className="h-4 w-4" />
          Esporta CSV
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Log Operazioni</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-0">
              <div>
                <Badge variant="outline" className="mr-2">
                  {item.action}
                </Badge>
                <span className="font-medium">{item.entityType}</span>
                {item.actorEmail && <span className="ml-2 text-xs text-muted-foreground">da {item.actorEmail}</span>}
              </div>
              <span className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</span>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">Nessuna attività registrata</p>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Precedente
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
            Successiva
          </Button>
        </div>
      )}
    </div>
  );
}
