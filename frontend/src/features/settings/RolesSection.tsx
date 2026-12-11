import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Edit2, KeyRound, Lock, Plus, Save, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import {
  settingsApi,
  type PermissionCatalogItem,
  type RoleItem,
} from './api';

const MODULE_ORDER = [
  'DASHBOARD',
  'CLIENTI',
  'ABBONAMENTI',
  'PAGAMENTI',
  'ACCESSI',
  'REPORT',
  'SISTEMA',
];

const MODULE_LABELS: Record<string, string> = {
  DASHBOARD: 'Dashboard',
  CLIENTI: 'Clienti',
  ABBONAMENTI: 'Abbonamenti',
  PAGAMENTI: 'Pagamenti & Cassa',
  ACCESSI: 'Accessi & Tornelli',
  REPORT: 'Report & Statistiche',
  SISTEMA: 'Sistema & Impostazioni',
};

interface RolesSectionProps {
  roles: RoleItem[];
  isLoading: boolean;
  permissionsCatalog: PermissionCatalogItem[];
}

export function RolesSection({
  roles,
  isLoading,
  permissionsCatalog,
}: RolesSectionProps) {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleItem | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<Set<string>>(new Set());

  const saveMutation = useMutation({
    mutationFn: (payload: {
      id?: string | number;
      data: Parameters<typeof settingsApi.createRole>[0];
    }) =>
      payload.id !== undefined
        ? settingsApi.updateRole(payload.id, payload.data)
        : settingsApi.createRole(payload.data),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['settings', 'roles'] });
      toast.success(vars.id !== undefined ? 'Ruolo aggiornato!' : 'Ruolo creato!');
      setModalOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Errore nel salvataggio ruolo',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: settingsApi.deleteRole,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'roles'] });
      toast.success('Ruolo eliminato');
      setDeleteTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Errore durante l'eliminazione del ruolo",
      );
    },
  });

  const groupedModules = useMemo(() => {
    const grouped: Record<string, PermissionCatalogItem[]> = {};
    for (const p of permissionsCatalog) {
      const mod = (p.module || 'ALTRO').toUpperCase();
      if (!grouped[mod]) grouped[mod] = [];
      grouped[mod].push(p);
    }
    const orderedKeys = [
      ...MODULE_ORDER.filter((m) => grouped[m]),
      ...Object.keys(grouped)
        .filter((m) => !MODULE_ORDER.includes(m))
        .sort(),
    ];
    return orderedKeys.map((mod) => ({
      mod,
      label: MODULE_LABELS[mod] || mod,
      perms: grouped[mod] ?? [],
    }));
  }, [permissionsCatalog]);

  function getPermLabel(permName: string): string {
    const found = permissionsCatalog.find((p) => p.name === permName);
    return found?.label || permName;
  }

  function openNewModal() {
    setEditing(null);
    setName('');
    setDescription('');
    setSelectedPerms(new Set());
    setModalOpen(true);
  }

  function openEditModal(r: RoleItem) {
    setEditing(r);
    setName(r.name ?? '');
    setDescription(r.description ?? '');
    const names = (r.permissions ?? []).map((p) =>
      typeof p === 'string' ? p : p.name,
    );
    setSelectedPerms(new Set(names));
    setModalOpen(true);
  }

  function togglePerm(permName: string) {
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(permName)) next.delete(permName);
      else next.add(permName);
      return next;
    });
  }

  function toggleModuleAll(perms: PermissionCatalogItem[]) {
    const allChecked = perms.every((p) => selectedPerms.has(p.name));
    setSelectedPerms((prev) => {
      const next = new Set(prev);
      for (const p of perms) {
        if (allChecked) next.delete(p.name);
        else next.add(p.name);
      }
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.warning('Inserisci il nome del ruolo');
      return;
    }
    if (selectedPerms.size === 0) {
      toast.warning('Seleziona almeno un permesso');
      return;
    }
    saveMutation.mutate({
      id: editing?.id,
      data: {
        name: trimmedName,
        description: description.trim(),
        permissions: Array.from(selectedPerms),
      },
    });
  }

  return (
    <section className="card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-indigo-500/10 text-indigo-400 rounded-xl shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">
              Ruoli &amp; Permessi Modulari
            </h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Crea ruoli personalizzati e seleziona i permessi granulari per ogni modulo dell&apos;applicazione.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="btn-primary text-xs py-2 px-3.5 shrink-0 min-h-9"
        >
          <Plus className="w-3.5 h-3.5" />
          Nuovo Ruolo
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isLoading ? (
          <div className="col-span-full py-8 text-center text-xs text-foreground-muted">
            Caricamento ruoli...
          </div>
        ) : roles.length === 0 ? (
          <div className="col-span-full py-8 text-center text-xs text-foreground-muted">
            Nessun ruolo configurato.
          </div>
        ) : (
          roles.map((r) => {
            const isSys = Boolean(r.isSystem ?? r.system);
            const permNames = (r.permissions ?? []).map((p) =>
              typeof p === 'string' ? p : p.name,
            );
            const assignedCount = Number(r.assignedUsersCount ?? 0);
            const deleteDisabled = assignedCount > 0;

            return (
              <div
                key={String(r.id)}
                className="rounded-xl border border-surface-border bg-surface-hover/20 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-foreground truncate">
                          {r.name}
                        </h3>
                        {isSys ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-primary/15 text-primary border border-primary/30">
                            Sistema
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Personalizzato
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-foreground-muted mt-1">
                        {r.description || 'Nessuna descrizione.'}
                      </p>
                    </div>
                    <span
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-surface-border text-[10px] font-semibold text-foreground-muted tabular-nums"
                      title="Operatori assegnati"
                    >
                      <Users className="w-3 h-3" />
                      {assignedCount}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle tabular-nums">
                      Permessi ({permNames.length})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {permNames.length > 0 ? (
                        permNames.map((pName) => (
                          <span
                            key={pName}
                            className="inline-flex items-center px-2 py-0.5 rounded bg-surface-hover/60 border border-surface-border text-[10px] font-medium text-foreground-muted"
                          >
                            {getPermLabel(pName)}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-foreground-subtle italic">
                          Nessun permesso
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-surface-border/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-foreground-subtle tabular-nums">
                    {assignedCount} operator{assignedCount === 1 ? 'e' : 'i'}{' '}
                    assegnat{assignedCount === 1 ? 'o' : 'i'}
                  </span>

                  {isSys ? (
                    <span
                      className="inline-flex items-center gap-1 text-[11px] text-foreground-subtle"
                      title="I ruoli di sistema non sono modificabili"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Sola lettura
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(r)}
                        className="btn-ghost py-1 px-2 min-h-8 text-xs text-foreground-muted hover:text-foreground"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Modifica
                      </button>
                      <button
                        type="button"
                        disabled={deleteDisabled}
                        onClick={() => setDeleteTarget(r)}
                        title={
                          deleteDisabled
                            ? `Impossibile eliminare: assegnato a ${assignedCount} operator${
                                assignedCount === 1 ? 'e' : 'i'
                              }`
                            : 'Elimina ruolo'
                        }
                        className={`btn-ghost py-1 px-2 min-h-8 text-xs ${
                          deleteDisabled
                            ? 'text-foreground-subtle opacity-50 cursor-not-allowed'
                            : 'text-red-400 hover:bg-red-500/10'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Elimina
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Role Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Modifica Ruolo' : 'Nuovo Ruolo'}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="flex flex-col min-h-0 flex-1 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0">
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1">
                  Nome Ruolo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                  placeholder="es. COORDINATORE"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1">
                  Descrizione
                </label>
                <input
                  type="text"
                  maxLength={255}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input"
                  placeholder="es. Gestione clienti, abbonamenti e cassa"
                />
              </div>
            </div>

            <div className="flex flex-col min-h-0 flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground-muted">
                  Permessi Modulari
                </span>
                <span className="text-[11px] font-medium text-primary tabular-nums">
                  {selectedPerms.size} selezionat
                  {selectedPerms.size === 1 ? 'o' : 'i'}
                </span>
              </div>

              <div className="overflow-y-auto pr-1 space-y-3 min-h-[160px] max-h-[45vh]">
                {groupedModules.length === 0 ? (
                  <div className="py-6 text-center text-xs text-foreground-muted">
                    Nessun permesso disponibile nel catalogo.
                  </div>
                ) : (
                  groupedModules.map(({ mod, label, perms }) => {
                    const checkedCount = perms.filter((p) =>
                      selectedPerms.has(p.name),
                    ).length;
                    const allChecked =
                      perms.length > 0 && checkedCount === perms.length;

                    return (
                      <div
                        key={mod}
                        className="rounded-xl border border-surface-border bg-surface-hover/15 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between border-b border-surface-border/60 pb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                            {label}
                          </span>
                          <label className="flex items-center gap-1.5 text-[11px] font-medium text-primary cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={allChecked}
                              onChange={() => toggleModuleAll(perms)}
                              className="rounded border-surface-border text-primary"
                            />
                            <span>Seleziona tutto</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {perms.map((p) => (
                            <label
                              key={p.name}
                              className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-surface-hover/40 cursor-pointer transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={selectedPerms.has(p.name)}
                                onChange={() => togglePerm(p.name)}
                                className="mt-0.5 shrink-0 rounded border-surface-border text-primary"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-foreground">
                                  {p.label || p.name}
                                </p>
                                {p.description && (
                                  <p className="text-[11px] text-foreground-subtle leading-snug">
                                    {p.description}
                                  </p>
                                )}
                              </div>
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-surface-border flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-ghost"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="btn-primary"
              >
                <Save className="w-4 h-4" />
                {saveMutation.isPending ? 'Salvataggio...' : 'Salva Ruolo'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Eliminare il ruolo "${deleteTarget?.name ?? ''}"?`}
        description="Questa operazione è irreversibile."
        confirmLabel="Sì, elimina"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </section>
  );
}
