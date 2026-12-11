import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Calendar, FileText, MinusCircle, Plus, Scale, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { useRealtime } from '@core/ws/useRealtime';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { formatCurrency, formatDate, triggerBlobDownload } from '@core/utils/format';
import { paymentsApi, type PaymentMethod, type PaymentType } from './api';

export function PaymentsPage() {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const [filterDate, setFilterDate] = useState(today);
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

  const items = listQuery.data ?? [];
  const { totalIncome, totalExpense, netBalance } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const p of items) {
      if (p.type === 'EXPENSE') exp += Number(p.amount) || 0;
      else inc += Number(p.amount) || 0;
    }
    return { totalIncome: inc, totalExpense: exp, netBalance: inc - exp };
  }, [items]);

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

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Header matching payments.html */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Cassa &amp; Incassi</h1>
          <p className="page-subtitle">Gestione entrate, uscite di cassa e bilancio</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-surface-border bg-surface p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => setFilterDate(today)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filterDate === today ? 'bg-surface-active text-foreground' : 'text-foreground-muted hover:text-foreground'
              }`}
            >
              Oggi
            </button>
            <button
              type="button"
              onClick={() => setFilterDate('')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filterDate === '' ? 'bg-surface-active text-foreground' : 'text-foreground-muted hover:text-foreground'
              }`}
            >
              Tutti
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3 py-1.5 shadow-sm">
            <Calendar className="h-4 w-4 text-primary" />
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="cursor-pointer border-none bg-transparent p-0 text-xs font-medium text-foreground focus:outline-none sm:text-sm"
            />
            {filterDate && (
              <button type="button" onClick={() => setFilterDate('')} className="ml-1 text-foreground-muted hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Button variant="secondary" size="sm" onClick={() => void handleExport('pdf')}>
            <FileText className="h-3.5 w-3.5" />
            <span>Esporta Report</span>
          </Button>

          <PermissionGuard permission="PAYMENT_WRITE">
            <Button
              variant="ghost"
              size="sm"
              className="border border-danger/30 text-danger hover:bg-danger/10"
              onClick={() => {
                setType('EXPENSE');
                setCreateOpen(true);
              }}
            >
              <MinusCircle className="h-3.5 w-3.5" />
              <span>Nuova Uscita</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setType('INCOME');
                setCreateOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuovo Incasso</span>
            </Button>
          </PermissionGuard>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="card flex flex-col justify-between p-4 transition-colors hover:border-emerald-500/30 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Totale Entrate</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <strong className="stat-value">{formatCurrency(totalIncome)}</strong>
            <p className="mt-0.5 text-[11px] text-foreground-subtle">Incassi del periodo filtrato</p>
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 transition-colors hover:border-danger/30 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Totale Uscite</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-danger/20 bg-danger/10 text-danger">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <strong className="stat-value">{formatCurrency(totalExpense)}</strong>
            <p className="mt-0.5 text-[11px] text-foreground-subtle">Spese registrate</p>
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 transition-colors hover:border-primary/30 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Bilancio Netto</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <Scale className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <strong className="stat-value">{formatCurrency(netBalance)}</strong>
            <p className="mt-0.5 text-[11px] text-foreground-subtle">Differenza cassa netta</p>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="table-shell">
        <table className="w-full text-left text-sm">
          <thead className="table-header border-b border-surface-border">
            <tr>
              <th className="px-5 py-3">Data</th>
              <th className="px-5 py-3">Tipo</th>
              <th className="px-5 py-3">Socio</th>
              <th className="px-5 py-3">Metodo</th>
              <th className="px-5 py-3">Importo</th>
              <th className="px-5 py-3">Note</th>
              <th className="px-5 py-3 text-right">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border">
            {items.map((p) => (
              <tr key={p.id} className="data-row">
                <td className="px-5 py-3 text-xs">{formatDate(p.paymentDate)}</td>
                <td className="px-5 py-3">
                  <Badge variant={p.type === 'INCOME' ? 'success' : 'destructive'}>
                    {p.type === 'INCOME' ? 'Entrata' : 'Uscita'}
                  </Badge>
                </td>
                <td className="px-5 py-3">
                  {p.userId ? (
                    <Link to={`/clients/${p.userId}`} className="font-medium hover:underline">
                      {p.userFullName ?? 'Socio'}
                    </Link>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-5 py-3 text-xs">{p.method}</td>
                <td className="px-5 py-3 font-semibold tabular-nums">{formatCurrency(p.amount)}</td>
                <td className="px-5 py-3 text-xs text-foreground-muted">{p.notes ?? '—'}</td>
                <td className="px-5 py-3 text-right">
                  <PermissionGuard permission="PAYMENT_WRITE">
                    <Button variant="ghost" size="icon" onClick={() => deleteMutation.mutate(p.id)}>
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </PermissionGuard>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-sm text-foreground-subtle">
                  Nessun movimento trovato
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{type === 'INCOME' ? 'Nuovo Incasso' : 'Nuova Uscita'}</DialogTitle>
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
                <Label>Metodo</Label>
                <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className="input">
                  <option value="CASH">Contanti (CASH)</option>
                  <option value="CARD">Carta (CARD)</option>
                  <option value="TRANSFER">Bonifico (TRANSFER)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Importo (€) *</Label>
                <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Data *</Label>
              <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required />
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
