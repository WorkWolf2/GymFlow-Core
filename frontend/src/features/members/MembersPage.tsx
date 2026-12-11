import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { PermissionGuard } from '@core/auth/guards';
import { ApiError } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Input } from '@core/components/ui/input';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { formatDate } from '@core/utils/format';
import { membersApi } from './api';
import { useMemberMutations, useMembers } from './hooks';
import type { Member } from './types';

function certBadge(status: string) {
  switch (status) {
    case 'VALID':
      return <Badge variant="success">Valido</Badge>;
    case 'EXPIRING_SOON':
      return <Badge variant="warning">In scadenza</Badge>;
    case 'EXPIRED':
      return <Badge variant="destructive">Scaduto</Badge>;
    default:
      return <Badge variant="secondary">Assente</Badge>;
  }
}

export function MembersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const { data, isLoading } = useMembers({
    search: search.trim() || undefined,
    status: status || undefined,
    page,
    size: 15,
  });
  const { deleteMember, invalidate } = useMemberMutations();

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMember.mutateAsync(deleteTarget.id);
      toast.success('Cliente eliminato');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione');
    }
  };

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    try {
      const res = await membersApi.importCsv(importFile, false);
      toast.success(`Importati ${res.importedCount} soci (${res.skippedCount} saltati)`);
      setImportOpen(false);
      setImportFile(null);
      invalidate();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore importazione CSV');
    } finally {
      setImporting(false);
    }
  };

  const members = data?.content ?? [];
  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Clienti</h1>
          <p className="text-sm text-muted-foreground">
            {data ? `${data.totalElements} soci registrati` : 'Anagrafica soci'}
          </p>
        </div>

        <PermissionGuard permission="USER_WRITE">
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importa CSV
            </Button>
            <Button asChild>
              <Link to="/clients/new">
                <Plus className="h-4 w-4" />
                Nuovo Cliente
              </Link>
            </Button>
          </div>
        </PermissionGuard>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Cerca nome, email, telefono, CF..."
            className="pl-9"
          />
        </div>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          aria-label="Filtra stato"
        >
          <option value="">Tutti gli stati</option>
          <option value="ACTIVE">Abbonamento attivo</option>
          <option value="EXPIRED">Senza abbonamento attivo</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Codice</th>
              <th className="px-4 py-3">Socio</th>
              <th className="px-4 py-3">Contatti</th>
              <th className="px-4 py-3">Abbonamento</th>
              <th className="px-4 py-3">Certificato</th>
              <th className="px-4 py-3">Ultimo Accesso</th>
              <th className="px-4 py-3 text-right">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={7} className="px-4 py-3">
                    <div className="h-6 animate-pulse rounded bg-muted" />
                  </td>
                </tr>
              ))
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  Nessun cliente trovato
                </td>
              </tr>
            ) : (
              members.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => navigate(`/clients/${m.id}`)}
                  className="cursor-pointer hover:bg-muted/40"
                >
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    #{m.clientCode ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{m.fullName}</div>
                    {m.fiscalCode && <div className="text-xs text-muted-foreground">{m.fiscalCode}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div>{m.email ?? '—'}</div>
                    <div className="text-muted-foreground">{m.phone ?? '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={m.hasActiveSubscription ? 'success' : 'secondary'}>
                      {m.hasActiveSubscription ? 'Attivo' : 'Non attivo'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {certBadge(m.certStatus)}
                    {m.certExpiryDate && (
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Scad. {formatDate(m.certExpiryDate)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {m.timeAgoText ?? 'Mai'}
                  </td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <PermissionGuard permission="USER_DELETE">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(m)}
                        aria-label={`Elimina ${m.fullName}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </PermissionGuard>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Pagina {page + 1} di {totalPages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Precedente
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              Successiva
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Eliminare il cliente?"
        description={`Stai per eliminare ${deleteTarget?.fullName ?? ''}. L'operazione è reversibile solo da database.`}
        confirmLabel="Elimina"
        destructive
        loading={deleteMember.isPending}
        onConfirm={handleDelete}
      />

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Importa Clienti da CSV</DialogTitle>
            <DialogDescription>Seleziona un file CSV compatibile con il tracciato GymFlow.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              type="file"
              accept=".csv"
              onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setImportOpen(false)}>
                Annulla
              </Button>
              <Button disabled={!importFile || importing} onClick={() => void handleImport()}>
                {importing ? 'Importazione...' : 'Avvia Import'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
