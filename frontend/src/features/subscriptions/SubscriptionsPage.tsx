import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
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
      toast.success('Tipologia creata');
      setCreateOpen(false);
      setName('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore creazione'),
  });

  const deleteMutation = useMutation({
    mutationFn: subscriptionsApi.deleteType,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscription-types'] });
      toast.success('Tipologia eliminata');
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione'),
  });

  const markPaidMutation = useMutation({
    mutationFn: (subscriptionId: string) => subscriptionsApi.markPaid(subscriptionId, true),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscriptions', 'unpaid'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Abbonamento segnato come pagato');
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
      active: true,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Abbonamenti</h1>
          <p className="text-sm text-muted-foreground">Catalogo listini e stato pagamenti</p>
        </div>

        <PermissionGuard permission="SUBSCRIPTION_WRITE">
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Nuova Tipologia
          </Button>
        </PermissionGuard>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(typesQuery.data ?? []).map((t) => (
          <Card key={t.id}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle className="text-base">{t.name}</CardTitle>
                <CardDescription>
                  {t.type}
                  {t.courseName ? ` · ${t.courseName}` : ''}
                </CardDescription>
              </div>
              <Badge variant={t.active ? 'success' : 'secondary'}>
                {t.active ? 'Attivo' : 'Disattivo'}
              </Badge>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <div>
                <div className="text-xl font-bold">{formatCurrency(t.defaultPrice)}</div>
                <div className="text-xs text-muted-foreground">
                  {t.validityDays ? `${t.validityDays} giorni` : 'Durata custom'}
                  {t.totalEntries ? ` · ${t.totalEntries} ingressi` : ''}
                </div>
              </div>
              <PermissionGuard permission="SUBSCRIPTION_WRITE">
                <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(t)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </PermissionGuard>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Unpaid subscriptions */}
      <Card>
        <CardHeader>
          <CardTitle>Abbonamenti da Incassare</CardTitle>
          <CardDescription>{unpaidQuery.data?.length ?? 0} posizioni aperte</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {unpaidQuery.data?.length ? (
            unpaidQuery.data.map((u) => (
              <div key={u.subscriptionId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div>
                  <Link to={`/clients/${u.userId}`} className="font-medium hover:underline">
                    {u.userFullName}
                  </Link>
                  <div className="text-xs text-muted-foreground">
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
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Nessun abbonamento da incassare</p>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuova Tipologia Abbonamento</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoria</Label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as SubscriptionCategory)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="ABBONAMENTO">ABBONAMENTO</option>
                  <option value="ASSICURAZIONE">ASSICURAZIONE</option>
                  <option value="PACCHETTO">PACCHETTO</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Prezzo (€) *</Label>
                <Input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Validità (giorni)</Label>
                <Input type="number" min="1" value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
              </div>
              {type === 'PACCHETTO' && (
                <div className="space-y-1.5">
                  <Label>Ingressi totali</Label>
                  <Input type="number" min="1" value={totalEntries} onChange={(e) => setTotalEntries(e.target.value)} />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Salvataggio...' : 'Crea'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Eliminare tipologia?"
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
