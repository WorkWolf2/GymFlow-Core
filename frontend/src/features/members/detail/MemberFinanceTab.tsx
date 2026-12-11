import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Dumbbell,
  FileDown,
  Pause,
  Pencil,
  Receipt,
  Ticket,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { formatCurrency, formatDate, triggerBlobDownload } from '@core/utils/format';
import type { PaymentItem } from '@features/payments/api';
import { memberDetailApi, type MemberSubscription, type MemberVoucher } from './api';

interface MemberFinanceTabProps {
  subscriptions: MemberSubscription[];
  payments: PaymentItem[];
  vouchers: MemberVoucher[];
  onEditSubscription: (sub: MemberSubscription) => void;
  onDeleteSubscription: (sub: MemberSubscription) => void;
  onStopAndGo: (sub: MemberSubscription) => void;
  onAddVoucher: () => void;
  onRefresh: () => void;
}

export function MemberFinanceTab({
  subscriptions,
  payments,
  vouchers,
  onEditSubscription,
  onDeleteSubscription,
  onStopAndGo,
  onAddVoucher,
  onRefresh,
}: MemberFinanceTabProps) {
  const [subLimit, setSubLimit] = useState(5);
  const [payLimit, setPayLimit] = useState(5);

  const handleMarkPaid = async (subId: string) => {
    try {
      await memberDetailApi.markSubscriptionPaid(subId, true);
      toast.success('Abbonamento segnato come saldato');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore aggiornamento pagamento');
    }
  };

  const handleDownloadReceipt = async (subId: string) => {
    try {
      const rec = await memberDetailApi.getReceiptBySubscription(subId);
      const blob = await memberDetailApi.downloadReceiptPdf(rec.id);
      triggerBlobDownload(blob, `ricevuta-${rec.id}.pdf`);
    } catch {
      toast.info('Nessuna ricevuta disponibile per questo abbonamento');
    }
  };

  const handleDeleteVoucher = async (id: string) => {
    try {
      await memberDetailApi.deleteVoucher(id);
      toast.success('Voucher eliminato');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione voucher');
    }
  };

  const visibleSubs = subscriptions.slice(0, subLimit);
  const visiblePayments = payments.slice(0, payLimit);

  return (
    <div className="space-y-5">
      {/* Stato Abbonamenti */}
      <div className="card flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Stato Abbonamenti</h2>
          </div>
          {subscriptions.length > 0 && (
            <span className="rounded-full border border-surface-border bg-surface-active px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground-muted">
              {subscriptions.length}
            </span>
          )}
        </div>

        <div className="max-h-[380px] flex-1 divide-y divide-surface-border overflow-y-auto">
          {visibleSubs.length ? (
            visibleSubs.map((sub) => {
              const subName =
                sub.subscriptionType?.name ?? sub.subscriptionTypeName ?? 'Abbonamento';
              const isQuotaAssociativa =
                sub.subscriptionType?.type === 'ASSICURAZIONE' ||
                subName.toLowerCase().includes('quota associativa');
              const showStopAndGo =
                !isQuotaAssociativa &&
                (sub.canApplyStopAndGo ??
                  (sub.active && !sub.stopAndGoApplied && !sub.stopAndGoUsed));

              return (
              <div key={sub.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm hover:bg-surface-hover/30">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-block size-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          sub.subscriptionType?.color ??
                          sub.courseColor ??
                          sub.color ??
                          '#6366f1',
                      }}
                    />
                    <span className="font-semibold text-foreground">{subName}</span>
                    {showStopAndGo && (
                      <button
                        type="button"
                        onClick={() => onStopAndGo(sub)}
                        className="my-1.5 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                        title="Sospendi 1 mese e proroga scadenza di 1 mese (9,90 €)"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        Stop&amp;Go (9,90 €)
                      </button>
                    )}
                    {sub.courseName && <Badge variant="outline">{sub.courseName}</Badge>}
                    <Badge variant={sub.active ? 'success' : 'secondary'}>
                      {sub.active ? 'Attivo' : 'Scaduto'}
                    </Badge>
                    <Badge variant={sub.paid ? 'success' : 'warning'}>
                      {sub.paid ? 'Saldato' : 'Da saldare'}
                    </Badge>
                    {!isQuotaAssociativa && sub.suspended ? (
                      <Badge variant="warning">
                        Sospeso Stop&amp;Go: {formatDate(sub.suspendedFrom)} → {formatDate(sub.suspendedTo)}
                      </Badge>
                    ) : !isQuotaAssociativa && (sub.stopAndGoApplied || sub.stopAndGoUsed) ? (
                      <Badge variant="outline">Stop&amp;Go applicato</Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-foreground-muted">
                    {formatDate(sub.startDate)} → {formatDate(sub.endDate)} · {formatCurrency(sub.price)}
                    {sub.remainingEntries != null &&
                      ` · ${sub.remainingEntries}${sub.totalEntries ? `/${sub.totalEntries}` : ''} ingressi`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!sub.paid && (
                    <button
                      type="button"
                      onClick={() => void handleMarkPaid(sub.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Salda
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownloadReceipt(sub.id)}
                    className="rounded-md p-1.5 text-foreground-muted hover:bg-surface-active hover:text-foreground"
                    title="Scarica Ricevuta PDF"
                  >
                    <FileDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditSubscription(sub)}
                    className="rounded-md p-1.5 text-foreground-muted hover:bg-surface-active hover:text-foreground"
                    title="Modifica abbonamento"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSubscription(sub)}
                    className="rounded-md p-1.5 text-danger hover:bg-danger/10"
                    title="Elimina abbonamento"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              );
            })
          ) : (
            <p className="px-5 py-6 text-center text-sm text-foreground-subtle">Nessun abbonamento attivo</p>
          )}
        </div>

        {subscriptions.length > subLimit && (
          <div className="border-t border-surface-border bg-surface-hover/10 p-2.5 text-center">
            <button
              type="button"
              onClick={() => setSubLimit((l) => l + 5)}
              className="btn-ghost inline-flex items-center gap-1.5 rounded-lg border border-primary/20 px-4 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Carica altri abbonamenti ({subscriptions.length - subLimit})</span>
            </button>
          </div>
        )}
      </div>

      {/* Storico Pagamenti */}
      <div className="card flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-foreground">Storico Pagamenti</h2>
          </div>
          {payments.length > 0 && (
            <span className="rounded-full border border-surface-border bg-surface-active px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground-muted">
              {payments.length}
            </span>
          )}
        </div>

        <div className="max-h-[380px] flex-1 divide-y divide-surface-border overflow-y-auto">
          {visiblePayments.length ? (
            visiblePayments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums text-foreground">{formatCurrency(p.amount)}</span>
                    <Badge variant="outline">{p.method}</Badge>
                  </div>
                  <p className="truncate text-xs text-foreground-muted">
                    {formatDate(p.paymentDate)} {p.notes ? `· ${p.notes}` : ''}
                  </p>
                </div>
                <Badge variant={p.type === 'EXPENSE' ? 'destructive' : 'success'}>
                  {p.type === 'EXPENSE' ? 'Uscita' : 'Incasso'}
                </Badge>
              </div>
            ))
          ) : (
            <p className="px-5 py-6 text-center text-sm text-foreground-subtle">Nessun pagamento registrato</p>
          )}
        </div>

        {payments.length > payLimit && (
          <div className="border-t border-surface-border bg-surface-hover/10 p-2.5 text-center">
            <button
              type="button"
              onClick={() => setPayLimit((l) => l + 5)}
              className="btn-ghost inline-flex items-center gap-1.5 rounded-lg border border-primary/20 px-4 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Carica altri pagamenti ({payments.length - payLimit})</span>
            </button>
          </div>
        )}
      </div>

      {/* Voucher */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-foreground">Voucher</h2>
          </div>
          <button type="button" onClick={onAddVoucher} className="text-xs font-semibold text-primary hover:underline">
            Aggiungi
          </button>
        </div>

        <div className="divide-y divide-surface-border">
          {vouchers.length ? (
            vouchers.map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div>
                  <div className="font-medium text-foreground">
                    {v.name || 'Voucher'} {v.code ? `(${v.code})` : ''}
                  </div>
                  <div className="text-xs text-foreground-muted">
                    {v.cost != null ? formatCurrency(v.cost) : '—'}
                    {v.remainingAmount != null ? ` · Residuo: ${formatCurrency(v.remainingAmount)}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteVoucher(v.id)}
                  className="rounded p-1.5 text-danger hover:bg-danger/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="px-5 py-6 text-center text-sm text-foreground-subtle">Nessun voucher registrato</p>
          )}
        </div>
      </div>
    </div>
  );
}
