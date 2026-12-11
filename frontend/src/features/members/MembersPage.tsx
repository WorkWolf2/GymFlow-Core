import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownAZ, ChevronDown, Filter, Search, Trash2, Upload, UserPlus, X } from 'lucide-react';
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
      return <Badge variant="success">Cert. Valido</Badge>;
    case 'EXPIRING_SOON':
      return <Badge variant="warning">Cert. in scadenza</Badge>;
    case 'EXPIRED':
      return <Badge variant="destructive">Cert. Scaduto</Badge>;
    default:
      return <Badge variant="secondary">Senza Cert.</Badge>;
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

  const withoutNfc = status === 'WITHOUT_NFC' ? true : status === 'HAS_NFC' ? false : undefined;
  const apiStatus =
    status === 'ACTIVE_SUB'
      ? 'ACTIVE'
      : status === 'EXPIRED_SUB'
        ? 'EXPIRED'
        : undefined;

  const { data, isLoading } = useMembers({
    search: search.trim() || undefined,
    status: apiStatus,
    withoutNfc,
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
    <div className="space-y-5 lg:space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Clienti</h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs tabular-nums text-foreground-muted">
            <span className="h-2 w-2 rounded-full bg-primary" />
            {data ? `${data.totalElements} clienti registrati` : 'Caricamento elenco clienti...'}
          </p>
        </div>

        <PermissionGuard permission="USER_WRITE">
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Importa CSV
            </Button>
            <Link to="/clients/new" className="btn-primary">
              <UserPlus className="h-4 w-4" />
              <span>Nuovo cliente</span>
            </Link>
          </div>
        </PermissionGuard>
      </div>

      {/* Controls: Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex max-w-2xl flex-1 flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <div className="client-search-box relative flex min-w-[220px] flex-1 items-center rounded-xl">
            <Search className="search-icon pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted transition-colors" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Cerca per #ID, nome, cognome, CF, tel..."
              className="h-10 w-full rounded-xl bg-transparent pl-10 pr-9 text-sm font-medium text-foreground placeholder:font-normal placeholder:text-foreground-muted focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(0);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-foreground-muted hover:bg-surface-active hover:text-foreground"
                title="Cancella ricerca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="client-filter-pill relative flex shrink-0 items-center rounded-xl">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-primary" />
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(0);
              }}
              className="h-10 w-auto max-w-[180px] cursor-pointer appearance-none rounded-xl bg-transparent pl-8 pr-7 text-xs font-medium text-foreground focus:outline-none sm:text-sm"
              title="Filtra per stato cliente"
            >
              <option value="" className="bg-surface text-foreground">
                Tutti gli stati
              </option>
              <option value="ACTIVE_SUB" className="bg-surface text-foreground">
                Abbonamento attivo
              </option>
              <option value="EXPIRED_SUB" className="bg-surface text-foreground">
                Abbonamento scaduto
              </option>
              <option value="HAS_NFC" className="bg-surface text-foreground">
                Con Tag NFC
              </option>
              <option value="WITHOUT_NFC" className="bg-surface text-foreground">
                Senza Tag NFC
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-muted" />
          </div>
        </div>

        {/* Indicators */}
        <div className="flex shrink-0 items-center gap-2.5 text-xs">
          <span className="mr-1 hidden text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle sm:inline">
            Indicatori
          </span>
          <span className="indicator-badge-success inline-flex select-none items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold">
            <span className="glow-dot-success" />
            <span>Torna</span>
          </span>
          <span className="indicator-badge-danger inline-flex select-none items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold">
            <span className="glow-dot-danger" />
            <span>A rischio</span>
          </span>
        </div>
      </div>

      {/* Table Container */}
      <div className="card overflow-hidden">
        <div className="grid grid-cols-[40px_1fr_auto] gap-3 rounded-t-xl border-b border-surface-border bg-surface-subtle/80 px-6 py-3.5 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle select-none sm:grid-cols-[40px_2.2fr_1.4fr_116px] sm:gap-5">
          <div className="w-10 shrink-0" />
          <div className="flex items-center gap-1">
            Cliente &amp; Info
            <ArrowDownAZ className="h-3.5 w-3.5 text-primary/80" />
          </div>
          <div className="hidden text-right sm:block">Stato &amp; Abbonamento</div>
          <div className="text-right">Azioni</div>
        </div>

        <div className="divide-y divide-surface-border">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded bg-surface-hover/80" />
              ))}
            </div>
          ) : members.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-foreground-muted">Nessun cliente trovato</div>
          ) : (
            members.map((m) => (
              <div
                key={m.id}
                onClick={() => navigate(`/clients/${m.id}`)}
                className="grid cursor-pointer grid-cols-[40px_1fr_auto] items-center gap-3 px-6 py-3.5 transition-colors hover:bg-surface-hover/70 sm:grid-cols-[40px_2.2fr_1.4fr_116px] sm:gap-5"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-surface-border bg-surface-subtle font-display text-xs font-bold text-primary">
                  {m.firstName?.[0]}
                  {m.lastName?.[0]}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold text-foreground">{m.fullName}</span>
                    <span className="font-mono text-[11px] text-foreground-subtle">#{m.clientCode ?? '—'}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-foreground-muted">
                    {m.phone ?? m.email ?? 'Nessun recapito'} {m.timeAgoText ? `· Ultimo accesso: ${m.timeAgoText}` : ''}
                  </div>
                </div>

                <div className="hidden flex-col items-end gap-1 sm:flex">
                  <div className="flex items-center gap-1.5">
                    <Badge variant={m.hasActiveSubscription ? 'success' : 'secondary'}>
                      {m.hasActiveSubscription ? 'Abb. Attivo' : 'Scaduto'}
                    </Badge>
                    {certBadge(m.certStatus)}
                  </div>
                  {m.certExpiryDate && (
                    <span className="text-[11px] text-foreground-subtle">
                      Scad. cert: {formatDate(m.certExpiryDate)}
                    </span>
                  )}
                </div>

                <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                  <PermissionGuard permission="USER_DELETE">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(m)}
                      aria-label={`Elimina ${m.fullName}`}
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </PermissionGuard>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-foreground-muted">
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
        description={`Stai per eliminare ${deleteTarget?.fullName ?? ''}.`}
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
            <Input type="file" accept=".csv" onChange={(e) => setImportFile(e.target.files?.[0] ?? null)} />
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
