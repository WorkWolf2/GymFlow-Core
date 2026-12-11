import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { Button } from '@core/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { formatCurrency, formatDate } from '@core/utils/format';
import { coursesApi } from '@features/courses/api';
import { subscriptionsApi } from './api';
import type { SubscriptionCategory, SubscriptionType } from './types';

const PRESET_COLORS = [
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
];

function safeHex(val?: string | null, fallback = '#6366f1'): string {
  return val && /^#[0-9A-Fa-f]{3,8}$/.test(val) ? val : fallback;
}

export function SubscriptionsPage() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SubscriptionType | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<SubscriptionCategory>('ABBONAMENTO');
  const [totalEntries, setTotalEntries] = useState('');
  const [courseId, setCourseId] = useState('');
  const [color, setColor] = useState('#6366f1');
  const [price, setPrice] = useState('');
  const [validityDays, setValidityDays] = useState('');
  const [forcedExpiry, setForcedExpiry] = useState('');

  const typesQuery = useQuery({
    queryKey: ['subscription-types'],
    queryFn: subscriptionsApi.listTypes,
  });

  const coursesQuery = useQuery({
    queryKey: ['courses', 'active'],
    queryFn: coursesApi.listCourses,
  });

  const activeCourses = coursesQuery.data ?? [];

  const saveMutation = useMutation({
    mutationFn: (payload: Parameters<typeof subscriptionsApi.createType>[0]) =>
      editingId
        ? subscriptionsApi.updateType(editingId, payload)
        : subscriptionsApi.createType(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscription-types'] });
      toast.success(editingId ? 'Piano aggiornato con successo' : 'Piano creato con successo');
      closeModal();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore durante il salvataggio.'),
  });

  const deleteMutation = useMutation({
    mutationFn: subscriptionsApi.deleteType,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['subscription-types'] });
      toast.success('Piano eliminato con successo');
      setDeleteTarget(null);
    },
    onError: () => toast.error("Errore durante l'eliminazione del piano"),
  });

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setType('ABBONAMENTO');
    setTotalEntries('');
    setCourseId('');
    setColor('#6366f1');
    setPrice('');
    setValidityDays('');
    setForcedExpiry('');
    setModalOpen(true);
  };

  const openEditModal = (sub: SubscriptionType) => {
    setEditingId(sub.id);
    setName(sub.name);
    setType(sub.type);
    setTotalEntries(sub.totalEntries != null ? String(sub.totalEntries) : '');
    setCourseId(sub.courseId ?? '');
    setColor(safeHex(sub.color));
    setPrice(sub.defaultPrice != null ? String(sub.defaultPrice) : '');
    setValidityDays(sub.validityDays != null ? String(sub.validityDays) : '');
    setForcedExpiry(sub.forcedExpiry ?? '');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate({
      name: name.trim(),
      type,
      defaultPrice: parseFloat(price) || 0,
      validityDays: parseInt(validityDays, 10) || 30,
      forcedExpiry: forcedExpiry || null,
      totalEntries: type === 'PACCHETTO' && totalEntries ? parseInt(totalEntries, 10) : null,
      courseId: type !== 'ASSICURAZIONE' && courseId ? courseId : null,
      color: safeHex(color),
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
          <button type="button" onClick={openCreateModal} className="btn-primary flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Nuovo Piano
          </button>
        </PermissionGuard>
      </div>

      {/* Table Card matching subscriptions.html */}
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
          {typesQuery.isLoading ? (
            <p className="px-5 py-8 text-center text-sm text-foreground-subtle">Caricamento in corso...</p>
          ) : (typesQuery.data?.length ?? 0) === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-foreground-subtle">Nessun piano trovato.</p>
          ) : (
            (typesQuery.data ?? []).map((sub) => {
              const c = safeHex(sub.color);
              const matchedCourse = sub.courseId ? activeCourses.find((x) => x.id === sub.courseId) : undefined;
              const courseName = sub.courseName || matchedCourse?.name || '';
              const courseColor = safeHex(sub.courseColor || matchedCourse?.color);
              const expiryText = sub.forcedExpiry
                ? `${sub.validityDays ?? '-'} giorni, fino al ${formatDate(sub.forcedExpiry)}`
                : `${sub.validityDays ?? '-'} giorni`;

              return (
                <div
                  key={sub.id}
                  className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-surface-hover"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 text-sm font-medium text-foreground">
                    <span
                      className="inline-block h-3.5 w-3.5 shrink-0 rounded-[4px] border border-white/10 shadow-sm"
                      style={{ backgroundColor: c }}
                    />
                    <span className="truncate">{sub.name}</span>
                  </div>

                  <div className="w-32 shrink-0 text-xs">
                    {sub.type === 'PACCHETTO' ? (
                      <span
                        className="inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-semibold"
                        style={{ backgroundColor: `${c}20`, color: c, borderColor: `${c}40` }}
                      >
                        Pacchetto{sub.totalEntries ? ` (${sub.totalEntries} ingressi)` : ''}
                      </span>
                    ) : sub.type === 'ASSICURAZIONE' ? (
                      <span className="inline-flex items-center rounded border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                        Quota Associativa
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded border border-surface-border bg-surface-active px-2 py-0.5 text-[10px] font-semibold text-foreground-muted">
                        Abbonamento
                      </span>
                    )}
                  </div>

                  <div className="hidden min-w-0 flex-1 sm:block">
                    {sub.courseId ? (
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-foreground">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/10"
                          style={{ backgroundColor: courseColor }}
                        />
                        <span className="truncate">{courseName || 'Corso associato'}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-foreground-subtle">-</span>
                    )}
                  </div>

                  <div className="w-28 shrink-0 text-sm text-primary tabular-nums">
                    {formatCurrency(sub.defaultPrice)}
                  </div>

                  <div className="hidden min-w-0 flex-1 truncate text-sm text-foreground-muted md:block">
                    {expiryText}
                  </div>

                  <div className="flex w-20 shrink-0 items-center justify-end gap-1">
                    <PermissionGuard permission="SUBSCRIPTION_WRITE">
                      <button
                        type="button"
                        onClick={() => openEditModal(sub)}
                        className="rounded p-1.5 text-foreground-muted transition-colors hover:bg-surface-active hover:text-primary"
                        title="Modifica piano"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(sub)}
                        className="rounded p-1.5 text-danger transition-colors hover:bg-danger-bg hover:text-red-400"
                        title="Elimina piano"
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

      {/* Create / Edit Modal matching subscriptions.html */}
      <Dialog open={modalOpen} onOpenChange={(o) => !o && closeModal()}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0">
          <DialogHeader className="border-b border-surface-border px-6 py-4">
            <DialogTitle>{editingId ? 'Modifica Piano / Pacchetto' : 'Nuovo Piano / Pacchetto'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Nome Piano / Pacchetto</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="es. Pacchetto 10 Ingressi, Mensile Base"
                className="input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Tipo</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as SubscriptionCategory)}
                required
                className="input"
              >
                <option value="ABBONAMENTO">Abbonamento</option>
                <option value="PACCHETTO">Pacchetto</option>
                <option value="ASSICURAZIONE">Quota Associativa</option>
              </select>
            </div>

            {type === 'PACCHETTO' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                  Numero di Ingressi Inclusi
                </label>
                <input
                  type="number"
                  min="1"
                  value={totalEntries}
                  onChange={(e) => setTotalEntries(e.target.value)}
                  placeholder="es. 10"
                  className="input"
                />
                <p className="mt-1 text-[10px] text-foreground-subtle">
                  Numero fisso di ingressi che scaleranno a ogni accesso consentito.
                </p>
              </div>
            )}

            {type !== 'ASSICURAZIONE' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                  Corso Associato (opzionale)
                </label>
                <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="input">
                  <option value="">-- Nessun corso associato --</option>
                  {activeCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.courseTypeName ? ` (${c.courseTypeName})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Colore Associato</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={safeHex(color)}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-10 w-10 cursor-pointer rounded border border-surface-border bg-transparent p-0.5"
                />
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="#6366f1"
                  className="input flex-1 font-mono text-xs uppercase"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {PRESET_COLORS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setColor(preset)}
                    className="h-6 w-6 rounded-md border border-white/20 transition-transform hover:scale-110"
                    style={{ backgroundColor: preset }}
                    aria-label={`Colore ${preset}`}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Prezzo (EUR)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="es. 49.99"
                className="input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Validità (Giorni)</label>
              <input
                type="number"
                min="1"
                required
                value={validityDays}
                onChange={(e) => setValidityDays(e.target.value)}
                placeholder="es. 30"
                className="input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                Fine fissa (opzionale)
              </label>
              <input
                type="date"
                value={forcedExpiry}
                onChange={(e) => setForcedExpiry(e.target.value)}
                className="input"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4">
              <Button type="button" variant="ghost" onClick={closeModal}>
                Annulla
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Salvataggio...' : editingId ? 'Salva Modifiche' : 'Crea'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Eliminare questo piano?"
        description="Sei sicuro di voler eliminare questo piano di abbonamento?"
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
