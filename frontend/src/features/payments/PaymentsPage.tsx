import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { useRealtime } from '@core/ws/useRealtime';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { formatCurrency, formatDate, triggerBlobDownload } from '@core/utils/format';
import { paymentsApi, type PaymentMethod, type PaymentType } from './api';

export function PaymentsPage() {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const [filterDate, setFilterDate] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [type, setType] = useState<PaymentType>('INCOME');
  const [paymentDate, setPaymentDate] = useState(today);
  const [notes, setNotes] = useState('');

  useRealtime('/topic/realtime', (ev) => {
    if (ev.entity?.toUpperCase() === 'PAYMENT') {
      void qc.invalidateQueries({ queryKey: ['payments'] });
    }
  });

  const listQuery = useQuery({
    queryKey: ['payments', filterDate],
    queryFn: () => paymentsApi.list(filterDate || undefined),
  });

  const statsQuery = useQuery({
    queryKey: ['payments', 'stats'],
    queryFn: paymentsApi.getStats,
  });

  const createMutation = useMutation({
    mutationFn: paymentsApi.create,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Movimento registrato');
      setCreateOpen(false);
      setAmount('');
      setNotes('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore registrazione'),
  });

  const deleteMutation = useMutation({
    mutationFn: paymentsApi.remove,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payments'] });
      toast.success('Movimento eliminato');
    },
  });

  const handleExport = async (fmt: 'csv' | 'pdf') => {
    const monthStart = `${today.slice(0, 7)}-01`;
    try {
      const blob =
        fmt === 'csv'
          ? await paymentsApi.downloadCsv(monthStart, today)
          : await paymentsApi.downloadPdf(monthStart, today);
      triggerBlobDownload(blob, `report-incassi-${monthStart}_${today}.${fmt}`);
    } catch {
      toast.error('Errore esportazione report');
    }
  };

  const items = listQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Incassi &amp; Movimenti</h1>
          <p className="text-sm text-muted-foreground">
            {statsQuery.data?.totalMonth != null
              ? `Totale mese: ${formatCurrency(Number(statsQuery.data.totalMonth))}`
              : 'Registro entrate e uscite'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleExport('csv')}>
            <Download className="h-4 w-4" />
            CSV Mese
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleExport('pdf')}>
            <Download className="h-4 w-4" />
            PDF Mese
          </Button>
          <PermissionGuard permission="PAYMENT_WRITE">
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Nuovo Movimento
            </Button>
          </PermissionGuard>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="max-w-xs"
        />
        {filterDate && (
          <Button variant="ghost" size="sm" onClick={() => setFilterDate('')}>
            Mostra tutti
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimenti ({items.length})</CardTitle>
          <CardDescription>Storico transazioni registrate</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-4">Data</th>
                <th className="py-2 pr-4">Tipo</th>
                <th className="py-2 pr-4">Socio</th>
                <th className="py-2 pr-4">Metodo</th>
                <th className="py-2 pr-4">Importo</th>
                <th className="py-2 pr-4">Note</th>
                <th className="py-2 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-4">{formatDate(p.paymentDate)}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={p.type === 'INCOME' ? 'success' : 'destructive'}>
                      {p.type === 'INCOME' ? 'Entrata' : 'Uscita'}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-4">
                    {p.userId ? (
                      <Link to={`/clients/${p.userId}`} className="font-medium hover:underline">
                        {p.userFullName ?? 'Socio'}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 pr-4">{p.method}</td>
                  <td className="py-2.5 pr-4 font-semibold">{formatCurrency(p.amount)}</td>
                  <td className="py-2.5 pr-4 text-xs text-muted-foreground">{p.notes ?? '—'}</td>
                  <td className="py-2.5 text-right">
                    <PermissionGuard permission="PAYMENT_WRITE">
                      <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(p.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </PermissionGuard>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground">
                    Nessun movimento trovato
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registra Movimento</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({
                amount: Number(amount),
                method,
                type,
                paymentDate,
                notes: notes.trim() || undefined,
              });
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as PaymentType)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="INCOME">Entrata</option>
                  <option value="EXPENSE">Uscita</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Metodo</Label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="CASH">Contanti (CASH)</option>
                  <option value="CARD">Carta (CARD)</option>
                  <option value="TRANSFER">Bonifico (TRANSFER)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Importo (€) *</Label>
                <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Data *</Label>
                <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Note</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                Registra
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
