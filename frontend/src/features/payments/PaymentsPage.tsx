import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Download,
  FileText,
  MinusCircle,
  Plus,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { useRealtime } from '@core/ws/useRealtime';
import { Button } from '@core/components/ui/button';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { formatCurrency, formatDate, triggerBlobDownload } from '@core/utils/format';
import { membersApi } from '@features/members/api';
import type { Member } from '@features/members/types';
import { paymentsApi, type PaymentItem, type PaymentMethod, type PaymentType } from './api';

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Contanti',
  CARD: 'Carta',
  TRANSFER: 'Bonifico',
  VOUCHER: 'Voucher',
};

export function PaymentsPage() {
  const qc = useQueryClient();
  const todayStr = new Date().toISOString().slice(0, 10);
  const firstDayOfMonth = `${todayStr.slice(0, 7)}-01`;

  const [filterDate, setFilterDate] = useState(todayStr);
  const [selectedType, setSelectedType] = useState<'ALL' | PaymentType>('ALL');
  const [selectedMethod, setSelectedMethod] = useState<'ALL' | PaymentMethod>('ALL');

  // Create modal state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentType, setPaymentType] = useState<PaymentType>('INCOME');
  const [paymentDate, setPaymentDate] = useState(todayStr);
  const [grossAmount, setGrossAmount] = useState('');
  const [discountAmount, setDiscountAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [notes, setNotes] = useState('');

  // Client search inside payment modal
  const [clientQuery, setClientQuery] = useState('');
  const [clientResults, setClientResults] = useState<Member[]>([]);
  const [searchingClients, setSearchingClients] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Member | null>(null);

  // Export modal state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFrom, setExportFrom] = useState(firstDayOfMonth);
  const [exportTo, setExportTo] = useState(todayStr);
  const [exportType, setExportType] = useState<'ALL' | PaymentType>('ALL');
  const [exportMethod, setExportMethod] = useState<'ALL' | PaymentMethod>('ALL');
  const [exportFormat, setExportFormat] = useState<'csv' | 'pdf'>('csv');
  const [exporting, setExporting] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<PaymentItem | null>(null);

  useRealtime('/topic/realtime', (ev) => {
    if (ev.entity?.toUpperCase() === 'PAYMENT') {
      void qc.invalidateQueries({ queryKey: ['payments'] });
    }
  });

  const listQuery = useQuery({
    queryKey: ['payments', filterDate],
    queryFn: () => paymentsApi.list(filterDate || undefined),
  });

  useEffect(() => {
    const q = clientQuery.trim();
    if (!q || selectedClient) {
      setClientResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingClients(true);
      try {
        const res = await membersApi.list({ search: q, size: 15 });
        setClientResults(res.content ?? []);
      } catch {
        setClientResults([]);
      } finally {
        setSearchingClients(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [clientQuery, selectedClient]);

  const createMutation = useMutation({
    mutationFn: paymentsApi.create,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(paymentType === 'EXPENSE' ? 'Uscita registrata con successo' : 'Incasso registrato con successo');
      closePaymentModal();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore durante il salvataggio.'),
  });

  const deleteMutation = useMutation({
    mutationFn: paymentsApi.remove,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['payments'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Transazione eliminata');
      setDeleteTarget(null);
    },
    onError: () => toast.error("Errore durante l'eliminazione della transazione"),
  });

  const filtered = useMemo(() => {
    const base = listQuery.data ?? [];
    return base.filter((p) => {
      if (selectedType !== 'ALL' && p.type !== selectedType) return false;
      if (selectedMethod !== 'ALL' && p.method !== selectedMethod) return false;
      return true;
    });
  }, [listQuery.data, selectedType, selectedMethod]);

  const { totalIncome, totalExpense, netBalance } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const p of filtered) {
      const amt = Math.abs(Number(p.amount) || 0);
      if (p.type === 'EXPENSE') exp += amt;
      else inc += amt;
    }
    return { totalIncome: inc, totalExpense: exp, netBalance: inc - exp };
  }, [filtered]);

  const grossNum = Math.max(Number(grossAmount) || 0, 0);
  const discountNum =
    paymentType === 'EXPENSE' ? 0 : Math.min(Math.max(Number(discountAmount) || 0, 0), grossNum);
  const netNum = Math.max(grossNum - discountNum, 0);

  const openPaymentModal = (kind: PaymentType) => {
    setPaymentType(kind);
    setPaymentDate(todayStr);
    setGrossAmount('');
    setDiscountAmount('');
    setMethod('CASH');
    setNotes('');
    setSelectedClient(null);
    setClientQuery('');
    setClientResults([]);
    setPaymentModalOpen(true);
  };

  const closePaymentModal = () => {
    setPaymentModalOpen(false);
    setSelectedClient(null);
    setClientQuery('');
    setClientResults([]);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      userId: selectedClient?.id,
      amount: paymentType === 'EXPENSE' ? grossNum : netNum,
      grossAmount: grossNum,
      discountAmount: discountNum,
      method,
      type: paymentType,
      paymentDate,
      notes: notes.trim() || null,
    });
  };

  const handleExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExporting(true);
    try {
      const blob = await paymentsApi.downloadReport({
        format: exportFormat,
        from: exportFrom,
        to: exportTo,
        type: exportType,
        method: exportMethod,
      });
      triggerBlobDownload(blob, `report_incassi_${exportFrom}_${exportTo}.${exportFormat}`);
      setExportModalOpen(false);
      toast.success(`${exportFormat.toUpperCase()} esportato con successo`);
    } catch {
      toast.error(`Errore durante il download del ${exportFormat.toUpperCase()}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Cassa &amp; Incassi</h1>
          <p className="page-subtitle">Gestione entrate, uscite di cassa e bilancio</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-surface-border bg-surface p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => setFilterDate(todayStr)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filterDate === todayStr
                  ? 'bg-surface-active text-foreground'
                  : 'text-foreground-muted hover:text-foreground'
              }`}
            >
              Oggi
            </button>
            <button
              type="button"
              onClick={() => setFilterDate('')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                filterDate === ''
                  ? 'bg-surface-active text-foreground'
                  : 'text-foreground-muted hover:text-foreground'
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
              title="Seleziona giorno"
            />
            {filterDate && (
              <button
                type="button"
                onClick={() => setFilterDate('')}
                className="ml-1 text-foreground-muted hover:text-foreground"
                title="Mostra tutti"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setExportFrom(firstDayOfMonth);
              setExportTo(todayStr);
              setExportType('ALL');
              setExportMethod('ALL');
              setExportFormat('csv');
              setExportModalOpen(true);
            }}
            className="btn-secondary !min-h-9 !px-3 !py-1.5 text-xs"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Esporta Report</span>
          </button>

          <PermissionGuard permission="PAYMENT_WRITE">
            <button
              type="button"
              onClick={() => openPaymentModal('EXPENSE')}
              className="btn-ghost !min-h-9 !px-3 !py-1.5 border border-danger/30 text-xs text-danger hover:bg-danger/10"
            >
              <MinusCircle className="h-3.5 w-3.5" />
              <span>Nuova Uscita</span>
            </button>
            <button
              type="button"
              onClick={() => openPaymentModal('INCOME')}
              className="btn-primary !min-h-9 !px-3 !py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuovo Incasso</span>
            </button>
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

      {/* Filters card */}
      <div className="card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
              Tipo:
            </span>
            <div className="inline-flex rounded-lg border border-surface-border bg-background p-0.5">
              {(
                [
                  ['ALL', 'Tutti'],
                  ['INCOME', 'Incassi'],
                  ['EXPENSE', 'Uscite'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSelectedType(val)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    selectedType === val
                      ? 'bg-surface-active text-foreground'
                      : 'text-foreground-muted hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle">
              Metodo:
            </span>
            <div className="inline-flex flex-wrap rounded-lg border border-surface-border bg-background p-0.5">
              {(
                [
                  ['ALL', 'Tutti'],
                  ['CASH', 'Contanti'],
                  ['CARD', 'Carta'],
                  ['TRANSFER', 'Bonifico'],
                  ['VOUCHER', 'Voucher'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSelectedMethod(val)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    selectedMethod === val
                      ? 'bg-surface-active text-foreground'
                      : 'text-foreground-muted hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Table Card matching payments.html */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-4 border-b border-surface-border bg-surface-subtle/80 px-6 py-3.5 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle select-none">
          <div className="w-24 shrink-0">Data</div>
          <div className="w-20 shrink-0">Tipo</div>
          <div className="min-w-0 flex-1">Cliente</div>
          <div className="w-28 shrink-0">Importo</div>
          <div className="hidden w-24 shrink-0 sm:block">Metodo</div>
          <div className="hidden min-w-0 flex-1 md:block">Note</div>
          <div className="w-12 shrink-0" />
        </div>

        <div className="divide-y divide-surface-border">
          {listQuery.isLoading ? (
            <div className="space-y-3 px-6 py-4">
              <div className="h-10 w-full animate-pulse rounded bg-surface-hover/80" />
              <div className="h-10 w-full animate-pulse rounded bg-surface-hover/80" />
              <div className="h-10 w-full animate-pulse rounded bg-surface-hover/80" />
            </div>
          ) : listQuery.isError ? (
            <p className="px-5 py-8 text-center text-sm text-danger">Errore nel caricamento dei movimenti.</p>
          ) : filtered.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-foreground-subtle">Nessuna transazione trovata.</p>
          ) : (
            filtered.map((p) => {
              const isExpense = p.type === 'EXPENSE';
              const discount = Number(p.discountAmount) || 0;
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-4 px-6 py-3 transition-colors hover:bg-surface-hover"
                >
                  <div className="w-24 shrink-0 text-sm text-foreground">{formatDate(p.paymentDate)}</div>
                  <div className="w-20 shrink-0">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        isExpense
                          ? 'border-danger/25 bg-danger/10 text-danger'
                          : 'border-success/25 bg-success/10 text-success'
                      }`}
                    >
                      {isExpense ? 'Uscita' : 'Incasso'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 truncate text-sm text-foreground">
                    {p.userId ? (
                      <Link to={`/clients/${p.userId}`} className="hover:text-primary hover:underline">
                        {p.userFullName ?? 'N/A'}
                      </Link>
                    ) : (
                      p.userFullName ?? 'N/A'
                    )}
                  </div>
                  <div className={`w-28 shrink-0 text-sm font-medium tabular-nums ${isExpense ? 'text-danger' : 'text-primary'}`}>
                    {formatCurrency(Math.abs(Number(p.amount) || 0))}
                    {discount > 0 && (
                      <div className="text-xs font-normal text-foreground-muted">
                        Sconto {formatCurrency(discount)}
                      </div>
                    )}
                  </div>
                  <div className="hidden w-24 shrink-0 text-sm text-foreground-muted sm:block">
                    {METHOD_LABELS[p.method] ?? p.method}
                  </div>
                  <div className="hidden min-w-0 flex-1 truncate text-sm text-foreground-muted md:block">
                    {p.notes || 'Nessuna nota'}
                  </div>
                  <div className="w-12 shrink-0 text-right">
                    <PermissionGuard permission="PAYMENT_WRITE">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        className="rounded p-1 text-danger transition-colors hover:bg-danger-bg hover:text-red-400"
                        title="Elimina"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </PermissionGuard>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal Esporta Report */}
      <Dialog open={exportModalOpen} onOpenChange={setExportModalOpen}>
        <DialogContent className="max-w-md p-0 overflow-hidden">
          <DialogHeader className="border-b border-surface-border px-6 py-4">
            <DialogTitle>Esporta Report Movimenti</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleExportSubmit(e)} className="space-y-4 p-6">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Da Data</label>
                <input type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} required className="input" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">A Data</label>
                <input type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} required className="input" />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Tipo Transazione</label>
              <select
                value={exportType}
                onChange={(e) => setExportType(e.target.value as 'ALL' | PaymentType)}
                className="input"
              >
                <option value="ALL">Tutti (Incassi e Uscite)</option>
                <option value="INCOME">Solo Incassi</option>
                <option value="EXPENSE">Solo Uscite</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Metodo di Pagamento</label>
              <select
                value={exportMethod}
                onChange={(e) => setExportMethod(e.target.value as 'ALL' | PaymentMethod)}
                className="input"
              >
                <option value="ALL">Tutti</option>
                <option value="CASH">Contanti</option>
                <option value="CARD">Carta / Bancomat</option>
                <option value="TRANSFER">Bonifico</option>
                <option value="VOUCHER">Voucher</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Formato</label>
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as 'csv' | 'pdf')}
                className="input"
              >
                <option value="csv">CSV (.csv) — Predefinito</option>
                <option value="pdf">PDF (.pdf)</option>
              </select>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setExportModalOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={exporting}>
                <Download className="h-4 w-4" />
                {exporting ? 'Generazione...' : `Scarica ${exportFormat.toUpperCase()}`}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Nuovo Incasso / Nuova Uscita */}
      <Dialog open={paymentModalOpen} onOpenChange={(o) => !o && closePaymentModal()}>
        <DialogContent className="max-w-md p-0 overflow-hidden">
          <DialogHeader className="border-b border-surface-border px-6 py-4">
            <DialogTitle>{paymentType === 'EXPENSE' ? 'Nuova Uscita' : 'Nuovo Incasso'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePaymentSubmit} className="space-y-4 p-6">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data</label>
              <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Importo lordo (€)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={grossAmount}
                onChange={(e) => setGrossAmount(e.target.value)}
                placeholder="es. 50.00"
                required
                className="input"
              />
            </div>

            {paymentType === 'INCOME' && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Sconto (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    placeholder="es. 5.00"
                    className="input"
                  />
                </div>
                <div className="flex items-center justify-between rounded border border-surface-border bg-background-tertiary px-3 py-2 text-sm">
                  <span className="text-foreground-muted">Totale incassato</span>
                  <strong className="text-primary">{formatCurrency(netNum)}</strong>
                </div>
              </>
            )}

            {/* Client search */}
            <div className="relative">
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Cliente (opzionale)</label>
              <div className="relative">
                <input
                  type="text"
                  value={clientQuery}
                  onChange={(e) => {
                    setSelectedClient(null);
                    setClientQuery(e.target.value);
                  }}
                  placeholder="Cerca cliente per nome, cognome o codice..."
                  className="input pr-8"
                  autoComplete="off"
                />
                {(clientQuery || selectedClient) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClient(null);
                      setClientQuery('');
                      setClientResults([]);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {!selectedClient && clientQuery.trim().length > 0 && (searchingClients || clientResults.length > 0) && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-52 overflow-y-auto rounded-lg border border-surface-border bg-surface shadow-xl">
                  {searchingClients ? (
                    <div className="p-3 text-center text-xs text-foreground-muted">Ricerca in corso...</div>
                  ) : (
                    clientResults.map((u) => {
                      const label = `${u.clientCode ? `#${u.clientCode} - ` : ''}${u.fullName}`;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setSelectedClient(u);
                            setClientQuery(label);
                            setClientResults([]);
                          }}
                          className="w-full border-b border-surface-border/40 px-3 py-2 text-left text-xs transition-colors last:border-0 hover:bg-surface-hover"
                        >
                          <div className="font-medium text-foreground">{label}</div>
                          {u.email && <span className="block truncate text-[11px] text-foreground-muted">{u.email}</span>}
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {selectedClient && (
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-primary">
                  <Check className="h-3.5 w-3.5" />
                  Cliente selezionato: {selectedClient.fullName}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Metodo</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                required
                className="input"
              >
                <option value="CASH">Contanti</option>
                <option value="CARD">Carta / Bancomat</option>
                <option value="TRANSFER">Bonifico</option>
                <option value="VOUCHER">Voucher</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Note (opzionale)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="es. Quota mensile, affitto, forniture..."
                className="input"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={closePaymentModal}>
                Annulla
              </Button>
              <Button
                type="submit"
                variant={paymentType === 'EXPENSE' ? 'destructive' : 'default'}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending
                  ? 'Salvataggio...'
                  : paymentType === 'EXPENSE'
                    ? 'Salva Uscita'
                    : 'Salva Incasso'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Eliminare questa transazione?"
        description="Verrà rimossa dai conteggi."
        confirmLabel="Sì, elimina"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
