import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Save, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import {
  settingsApi,
  type PermissionCatalogItem,
  type RoleItem,
  type StaffMember,
} from './api';

interface StaffSectionProps {
  roles: RoleItem[];
  permissionsCatalog: PermissionCatalogItem[];
  onForbidden?: () => void;
}

export function StaffSection({
  roles,
  permissionsCatalog,
  onForbidden,
}: StaffSectionProps) {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [active, setActive] = useState(true);

  const staffQuery = useQuery({
    queryKey: ['settings', 'staff'],
    queryFn: settingsApi.listStaff,
    retry: false,
  });

  useEffect(() => {
    if (staffQuery.error instanceof ApiError && staffQuery.error.status === 403) {
      onForbidden?.();
    }
  }, [staffQuery.error, onForbidden]);

  const saveMutation = useMutation({
    mutationFn: (payload: {
      id?: string;
      data: Parameters<typeof settingsApi.createStaff>[0];
    }) =>
      payload.id
        ? settingsApi.updateStaff(payload.id, payload.data)
        : settingsApi.createStaff(payload.data),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['settings', 'staff'] });
      void qc.invalidateQueries({ queryKey: ['settings', 'roles'] });
      toast.success(vars.id ? 'Operatore aggiornato!' : 'Operatore creato!');
      setModalOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Errore nel salvataggio operatore',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: settingsApi.deleteStaff,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'staff'] });
      void qc.invalidateQueries({ queryKey: ['settings', 'roles'] });
      toast.success('Operatore eliminato');
      setDeleteTarget(null);
    },
    onError: () => toast.error("Errore durante l'eliminazione"),
  });

  function openNewModal() {
    setEditing(null);
    setFirstName('');
    setLastName('');
    setEmail('');
    setPassword('');
    setRoleId(roles[0] ? String(roles[0].id) : '');
    setActive(true);
    setModalOpen(true);
  }

  function openEditModal(u: StaffMember) {
    setEditing(u);
    setFirstName(u.firstName ?? '');
    setLastName(u.lastName ?? '');
    setEmail(u.email ?? '');
    setPassword('');
    setRoleId(
      u.roleId !== null && u.roleId !== undefined
        ? String(u.roleId)
        : roles[0]
          ? String(roles[0].id)
          : '',
    );
    setActive(u.active !== false);
    setModalOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    saveMutation.mutate({
      id: editing?.id,
      data: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password: password || undefined,
        roleId,
        active,
      },
    });
  }

  function getPermLabel(permName: string): string {
    const found = permissionsCatalog.find((p) => p.name === permName);
    return found?.label || permName;
  }

  const selectedRole = roles.find((r) => String(r.id) === String(roleId));
  const selectedRolePerms = (selectedRole?.permissions ?? []).map((p) =>
    typeof p === 'string' ? p : p.name,
  );

  const staffUsers = staffQuery.data ?? [];

  return (
    <section className="card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">
              Gestione Operatori / Staff
            </h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Crea account collaboratori e assegna ruoli con accesso limitato alle pagine dell&apos;applicazione.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="btn-primary text-xs py-2 px-3.5 shrink-0 min-h-9"
        >
          <UserPlus className="w-3.5 h-3.5" />
          Nuovo Operatore
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-surface-border">
        <table className="w-full text-left text-xs text-foreground">
          <thead className="bg-surface-hover/50 text-foreground-muted border-b border-surface-border uppercase font-semibold">
            <tr>
              <th className="py-2.5 px-3">Operatore</th>
              <th className="py-2.5 px-3">Email</th>
              <th className="py-2.5 px-3">Ruolo</th>
              <th className="py-2.5 px-3">Stato</th>
              <th className="py-2.5 px-3 text-right">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border/50">
            {staffQuery.isLoading ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-foreground-muted">
                  Caricamento operatori...
                </td>
              </tr>
            ) : staffUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-foreground-muted">
                  Nessun operatore configurato.
                </td>
              </tr>
            ) : (
              staffUsers.map((u) => {
                const initials =
                  ((u.firstName?.[0] ?? '') + (u.lastName?.[0] ?? '')).toUpperCase() ||
                  'U';
                const matchedRole = roles.find(
                  (r) => String(r.id) === String(u.roleId) || r.name === u.roleName,
                );
                const isSysRole = matchedRole
                  ? Boolean(matchedRole.isSystem ?? matchedRole.system)
                  : u.roleName === 'ADMIN';
                const roleBadge =
                  u.roleName === 'ADMIN'
                    ? 'bg-primary/15 text-primary border-primary/30'
                    : isSysRole
                      ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
                const displayName =
                  u.fullName || `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();

                return (
                  <tr
                    key={u.id}
                    className="hover:bg-surface-hover/30 transition-colors"
                  >
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                          {initials}
                        </div>
                        <p className="font-medium text-foreground">{displayName}</p>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-foreground-muted font-mono text-[11px]">
                      {u.email}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${roleBadge}`}
                      >
                        {u.roleName}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {u.active ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-400">
                          Attivo
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-red-500/10 text-red-400">
                          Disattivato
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="btn-ghost py-1 px-2 min-h-8 text-xs text-foreground-muted hover:text-foreground"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Modifica
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          className="btn-ghost py-1 px-2 min-h-8 text-xs text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Elimina
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Staff Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Modifica Operatore' : 'Nuovo Operatore'}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="input"
                  placeholder="es. Mario"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1">
                  Cognome
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="input"
                  placeholder="es. Rossi"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1">
                Email (Login)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                placeholder="es. reception@palestra.it"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1">
                Password
              </label>
              <input
                type="password"
                required={!editing}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                placeholder="••••••••"
              />
              <p className="text-[11px] text-foreground-subtle mt-1">
                {editing
                  ? 'Lascia vuoto per mantenere la password attuale.'
                  : 'Obbligatoria per nuovi account (min. 6 caratteri).'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1">
                Ruolo (Sezioni visualizzabili)
              </label>
              <select
                required
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="input"
              >
                {roles.map((r) => {
                  const isSys = Boolean(r.isSystem ?? r.system);
                  return (
                    <option key={String(r.id)} value={String(r.id)}>
                      {r.name} ({isSys ? 'Sistema' : 'Personalizzato'})
                    </option>
                  );
                })}
              </select>
              <div className="mt-2 p-2.5 bg-surface-hover/30 rounded border border-surface-border text-[11px] text-foreground-muted">
                {selectedRole ? (
                  <>
                    <p className="text-foreground font-medium">
                      {selectedRole.description ||
                        'Permessi associati al ruolo selezionato.'}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {selectedRolePerms.length > 0 ? (
                        selectedRolePerms.map((pName) => (
                          <span
                            key={pName}
                            className="inline-flex items-center px-1.5 py-0.5 rounded bg-surface border border-surface-border text-[10px] font-medium text-foreground-muted"
                          >
                            {getPermLabel(pName)}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-foreground-subtle">
                          Nessun permesso assegnato
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <span>Seleziona un ruolo</span>
                )}
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded border-surface-border text-primary"
              />
              <span className="text-sm text-foreground">Account Attivo</span>
            </label>

            <div className="pt-3 border-t border-surface-border flex items-center justify-end gap-2.5">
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
                {saveMutation.isPending ? 'Salvataggio...' : 'Salva Operatore'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Eliminare ${
          deleteTarget?.fullName ||
          `${deleteTarget?.firstName ?? ''} ${deleteTarget?.lastName ?? ''}`.trim() ||
          'questo operatore'
        }?`}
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
