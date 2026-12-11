import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { httpClient } from '@core/api/httpClient';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { formatCurrency, triggerBlobDownload } from '@core/utils/format';
import type { DashboardAnalytics } from '@features/dashboard/types';

export function ReportsPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);

  const analyticsQuery = useQuery({
    queryKey: ['reports', 'analytics'],
    queryFn: () => httpClient.get<DashboardAnalytics>('/api/dashboard/analytics'),
  });

  const handleExport = async (kind: 'csv' | 'pdf' | 'excel') => {
    try {
      if (kind === 'csv') {
        const blob = await httpClient.blob(`/api/reports/csv?from=${from}&to=${to}`);
        triggerBlobDownload(blob, `report-${from}_${to}.csv`);
      } else if (kind === 'pdf') {
        const blob = await httpClient.blob(`/api/reports/pdf?from=${from}&to=${to}`);
        triggerBlobDownload(blob, `report-${from}_${to}.pdf`);
      } else {
        const blob = await httpClient.blob('/api/reports/clients-detailed/excel');
        triggerBlobDownload(blob, `clienti-dettaglio-${today}.xlsx`);
      }
    } catch {
      toast.error('Errore generazione report');
    }
  };

  const a = analyticsQuery.data;

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Report &amp; Statistiche</h1>
          <p className="page-subtitle">Esportazioni contabili e analisi avanzate</p>
        </div>
      </div>

      {a && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Ricavi Mese</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold">{formatCurrency(a.economics.revenue)}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Valore Rinnovi a Rischio (7gg)</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold text-amber-400">
              {formatCurrency(a.forecast.renewalValueAtRisk)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Previsione Prossimo Mese</CardDescription>
            </CardHeader>
            <CardContent className="text-2xl font-bold text-emerald-400">
              {formatCurrency(a.forecast.expectedRevenueNextMonth)}
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Esportazioni</CardTitle>
          <CardDescription>Seleziona l&apos;intervallo date per i report economici</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid max-w-md grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Dal</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Al</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void handleExport('csv')}>
              <Download className="h-4 w-4" />
              Report CSV
            </Button>
            <Button variant="outline" onClick={() => void handleExport('pdf')}>
              <FileText className="h-4 w-4" />
              Report PDF
            </Button>
            <Button onClick={() => void handleExport('excel')}>
              <FileSpreadsheet className="h-4 w-4" />
              Excel Clienti Dettagliato
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
