import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { formatCurrency, formatDate } from '@core/utils/format';
import { subscriptionsApi } from './api';
import type { SubscriptionCategory, SubscriptionType } from './types';

export function SubscriptionsPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SubscriptionType | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<SubscriptionCategory>('ABBONAMENTO');
  const [price, setPrice] = useState('50');
  const [validityDays, setValidityDays] = useState('30');
  const [totalEntries, setTotalEntries] = useState('');
  const [color, setColor] = useState('#6366f1');

  const typesQuery = useQuery({
    queryKey: ['subscription-types'],
    queryFn: subscriptionsApi.listTypes,
  });

  const unpaidQuery = useQuery({
    queryKey: ['subscriptions', 'unpaid'],
    queryFn: subscriptionsApi.listUnpaid,
  });

  const createMutation = useMutation({
    mutationFn: subscriptionsApi.createType,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscription-types'] });
      toast.success('Piano creato');
      setCreateOpen(false);
      setName('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore creazione'),
  });

  const deleteMutation = useMutation({
    mutationFn: subscriptionsApi.deleteType,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscription-types'] });
      toast.success('Piano eliminato');
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione'),
  });

  const markPaidMutation = useMutation({
    mutationFn: (subscriptionId: string) => subscriptionsApi.markPaid(subscriptionId, true),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriptions', 'unpaid'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Abbonamento segnato come saldato');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore aggiornamento'),
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      name: name.trim(),
      type,
      defaultPrice: Number(price) || 0,
      validityDays: validityDays ? Number(validityDays) : null,
      totalEntries: type === 'PACCHETTO' && totalEntries ? Number(totalEntries) : null,
      color,
      active: true,
    });
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Piani di Abbonamento</h1>
          <p className="page-subtitle">Configura i piani disponibili per i clienti</p>
        </div>

        <PermissionGuard permission="SUBSCRIPTION_WRITE">
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Nuovo Piano
          </Button>
        </PermissionGuard>
      </div>

      {/* Table matching subscriptions.html */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-4 border-b border-surface-border bg-surface-hover/20 px-6 py-3.5 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle select-none">
          <div className="min-w-0 flex-1">Nome Piano</div>
          <div className="w-32 shrink-0">Tipo</div>
          <div className="hidden min-w-0 flex-1 sm:block">Corso</div>
          <div className="w-28 shrink-0">Prezzo</div>
          <div className="hidden min-w-0 flex-1 md:block">Scadenza / Validità</div>
          <div className="w-20 shrink-0 text-right">Azioni</div>
        </div>
        <div className="divide-y divide-surface-border">
          {(typesQuery.data ?? []).map((t) => (
            <div key={t.id} className="flex items-center gap-4 px-6 py-3.5 text-sm hover:bg-surface-hover/40">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: t.color ?? '#6366f1' }}
                />
                <span className="truncate font-medium text-foreground">{t.name}</span>
              </div>
              <div className="w-32 shrink-0">
                <Badge variant="outline">{t.type}</Badge>
              </div>
              <div className="hidden min-w-0 flex-1 truncate text-xs text-foreground-muted sm:block">
                {t.courseName ?? '—'}
              </div>
              <div className="w-28 shrink-0 font-semibold tabular-nums">{formatCurrency(t.defaultPrice)}</div>
              <div className="hidden min-w-0 flex-1 text-xs text-foreground-muted md:block">
                {t.validityDays ? `${t.validityDays} giorni` : 'Custom'}
                {t.totalEntries ? ` · ${t.totalEntries} ingressi` : ''}
              </div>
              <div className="flex w-20 shrink-0 justify-end">
                <PermissionGuard permission="SUBSCRIPTION_WRITE">
                  <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(t)}>
                    <Trash2 className="h-4 w-4 text-danger" />
                  </Button>
                </PermissionGuard>
              </div>
            </div>
          ))}
          {typesQuery.data?.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-foreground-subtle">Nessun piano configurato</p>
          )}
        </div>
      </div>

      {/* Unpaid list */}
      {(unpaidQuery.data?.length ?? 0) > 0 && (
        <div className="card overflow-hidden">
          <div className="border-b border-surface-border bg-surface-subtle/50 px-6 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Abbonamenti da Saldare ({unpaidQuery.data?.length ?? 0})
            </h2>
          </div>
          <div className="divide-y divide-surface-border">
            {unpaidQuery.data?.map((u) => (
              <div key={u.subscriptionId} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-sm">
                <div>
                  <Link to={`/clients/${u.userId}`} className="font-medium hover:underline">
                    {u.userFullName}
                  </Link>
                  <div className="text-xs text-foreground-muted">
                    {u.subscriptionName} · {formatDate(u.startDate)} → {formatDate(u.endDate)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="warning">{formatCurrency(u.price)}</Badge>
                  <PermissionGuard permission="SUBSCRIPTION_WRITE">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={markPaidMutation.isPending}
                      onClick={() => markPaidMutation.mutate(u.subscriptionId)}
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      Segna Pagato
                    </Button>
                  </PermissionGuard>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuovo Piano / Pacchetto</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome Piano / Pacchetto</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tipo</Label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as SubscriptionCategory)}
                  className="input"
                >
                  <option value="ABBONAMENTO">Abbonamento</option>
                  <option value="PACCHETTO">Pacchetto</option>
                  <option value="ASSICURAZIONE">Quota Associativa</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Colore</Label>
                <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 p-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Prezzo (€)</Label>
                <Input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Validità (giorni)</Label>
                <Input type="number" min="1" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
              </div>
            </div>
            {type === 'PACCHETTO' && (
              <div className="space-y-1.5">
                <Label>Numero di Ingressi Inclusi</Label>
                <Input type="number" min="1" value={totalEntries} onChange={(e) => setTotalEntries(e.target.value)} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Salvataggio...' : 'Crea Piano'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Eliminare il piano?"
        description={`Eliminare "${deleteTarget?.name ?? ''}"?`}
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
