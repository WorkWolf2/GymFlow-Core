import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownAZ,
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Contact,
  CreditCard,
  ExternalLink,
  Eye,
  Filter,
  Hash,
  History,
  Mail,
  MoreHorizontal,
  Package,
  PanelRight,
  Phone,
  Search,
  Tag,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { httpClient, ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import type { SubscriptionType } from '@features/subscriptions/types';
import { useMemberMutations, useMembers } from './hooks';
import type { Member } from './types';

const PREDICTION_COLORS = ['#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981'];

export function MembersPage() {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [packageFilter, setPackageFilter] = useState('');
  const [page, setPage] = useState(0);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [drawerMember, setDrawerMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [removeNfcTarget, setRemoveNfcTarget] = useState<Member | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerMember(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const packagesQuery = useQuery({
    queryKey: ['subscription-types', 'PACCHETTO'],
    queryFn: () => httpClient.get<SubscriptionType[]>('/api/subscription-types?type=PACCHETTO'),
  });

  const { data, isLoading, isError } = useMembers({
    search: debouncedSearch || undefined,
    status: statusFilter || undefined,
    page,
    size: 10,
  });

  const { deleteMember, invalidate } = useMemberMutations();

  const removeNfcMutation = useMutation({
    mutationFn: (userId: string) => httpClient.del<void>(`/api/nfc/user/${userId}`),
    onSuccess: () => {
      toast.success('Tag NFC dissociato con successo');
      setRemoveNfcTarget(null);
      invalidate();
      void qc.invalidateQueries({ queryKey: ['members'] });
    },
    onError: () => toast.error('Errore durante la cancellazione del tag NFC'),
  });

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMember.mutateAsync(deleteTarget.id);
      toast.success('Cliente disattivato con successo');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore durante la disattivazione del cliente');
    }
  };

  const members = data?.content ?? [];
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Clienti</h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs tabular-nums text-foreground-muted">
            <span className={`h-2 w-2 rounded-full ${isLoading ? 'animate-pulse bg-primary' : 'bg-emerald-500'}`} />
            {isLoading ? (
              'Caricamento elenco clienti...'
            ) : (
              <>
                <strong>{totalElements}</strong> clienti registrati in totale
              </>
            )}
          </p>
        </div>

        <PermissionGuard permission="USER_WRITE">
          <Link to="/clients/new" className="btn-primary flex items-center gap-2 shadow-sm transition-all hover:shadow">
            <UserPlus className="h-4 w-4" />
            <span>Nuovo cliente</span>
          </Link>
        </PermissionGuard>
      </div>

      {/* Controls: Search & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex max-w-2xl flex-1 flex-wrap items-center gap-2.5 sm:flex-nowrap">
          {/* Search Box */}
          <div className="client-search-box relative flex min-w-[220px] flex-1 items-center rounded-xl">
            <Search className="search-icon pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted transition-colors" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setDebouncedSearch(searchInput.trim());
                  setPage(0);
                }
              }}
              placeholder="Cerca per #ID, nome, cognome, CF, tel..."
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full rounded-xl bg-transparent pl-10 pr-9 text-sm font-medium text-foreground placeholder:font-normal placeholder:text-foreground-muted focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setPackageFilter('');
                  setStatusFilter('');
                  setPage(0);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-foreground-muted transition-colors hover:bg-surface-active hover:text-foreground"
                title="Cancella ricerca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter Pill */}
          <div className="client-filter-pill relative flex shrink-0 items-center rounded-xl">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-primary" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="h-10 w-auto max-w-[170px] cursor-pointer appearance-none rounded-xl bg-transparent pl-8 pr-7 text-xs font-medium text-foreground focus:outline-none sm:text-sm"
              title="Filtra per stato cliente"
            >
              <option value="" className="bg-surface text-foreground">Tutti gli stati</option>
              <option value="ACTIVE_SUB" className="bg-surface text-foreground">Abbonamento attivo</option>
              <option value="EXPIRED_SUB" className="bg-surface text-foreground">Abbonamento scaduto</option>
              <option value="VALID_CERT" className="bg-surface text-foreground">Certificato valido</option>
              <option value="EXPIRED_CERT" className="bg-surface text-foreground">Certificato scaduto</option>
              <option value="HAS_NFC" className="bg-surface text-foreground">Con Tag NFC</option>
              <option value="WITHOUT_NFC" className="bg-surface text-foreground">Senza Tag NFC</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-muted" />
          </div>

          {/* Package Filter Pill */}
          <div className="client-filter-pill relative flex shrink-0 items-center rounded-xl">
            <Package className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-primary" />
            <select
              value={packageFilter}
              onChange={(e) => {
                const val = e.target.value;
                setPackageFilter(val);
                setSearchInput(val);
                setDebouncedSearch(val);
                setPage(0);
              }}
              className="h-10 w-auto max-w-[165px] cursor-pointer appearance-none rounded-xl bg-transparent pl-8 pr-7 text-xs font-medium text-foreground focus:outline-none sm:text-sm"
              title="Filtra per pacchetto"
            >
              <option value="" className="bg-surface text-foreground">Tutti i pacchetti</option>
              {(packagesQuery.data ?? []).map((t) => (
                <option key={t.id} value={t.name} className="bg-surface text-foreground">
                  Pacchetto: {t.name}
                </option>
              ))}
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
      <div className="card overflow-visible rounded-xl border border-surface-border bg-surface shadow-sm">
        {/* Table Sub-Header */}
        <div className="grid grid-cols-[40px_1fr_auto] gap-3 rounded-t-xl border-b border-surface-border bg-surface-subtle/80 px-6 py-3.5 text-[10px] font-bold uppercase tracking-wider text-foreground-subtle select-none sm:grid-cols-[40px_2.2fr_1.4fr_116px] sm:gap-5">
          <div className="w-10 shrink-0" />
          <div className="flex items-center gap-1">
            Cliente &amp; Info
            <ArrowDownAZ className="h-3.5 w-3.5 text-primary/80" />
          </div>
          <div className="hidden text-right sm:block">Stato &amp; Abbonamento</div>
          <div className="text-right">Azioni</div>
        </div>

        {/* Client Rows */}
        <div className="divide-y divide-surface-border/60">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="grid animate-pulse grid-cols-[40px_1fr] items-center gap-3 border-b border-surface-border/40 px-6 py-4 sm:grid-cols-[40px_2.2fr_1.4fr_90px] sm:gap-5"
              >
                <div className="h-10 w-10 shrink-0 rounded-full bg-surface-active" />
                <div className="space-y-2">
                  <div className="h-3.5 w-48 rounded bg-surface-active" />
                  <div className="h-2.5 w-32 rounded bg-surface-active" />
                  <div className="h-3 w-64 rounded bg-surface-active" />
                </div>
                <div className="hidden items-center justify-end gap-2 sm:flex">
                  <div className="h-6 w-20 rounded-full bg-surface-active" />
                  <div className="h-6 w-24 rounded-full bg-surface-active" />
                </div>
                <div className="hidden sm:block">
                  <div className="ml-auto h-8 w-8 rounded bg-surface-active" />
                </div>
              </div>
            ))
          ) : isError ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center text-rose-400">
              <p className="text-sm font-medium">Errore durante il caricamento dei clienti. Riprova.</p>
            </div>
          ) : members.length === 0 ? (
            <div className="flex flex-col items-center justify-center space-y-4 px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-surface-border bg-surface-active text-foreground-subtle">
                <Users className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  {debouncedSearch || statusFilter
                    ? 'Nessun risultato trovato con i filtri correnti'
                    : 'Nessun cliente registrato'}
                </p>
                <p className="mx-auto max-w-xs text-xs text-foreground-muted">
                  {debouncedSearch || statusFilter
                    ? "Prova a controllare l'ortografia, azzerare i filtri o inserire termini diversi."
                    : 'Inizia registrando un nuovo utente cliccando sul pulsante in alto.'}
                </p>
              </div>
            </div>
          ) : (
            members.map((user) => {
              const hasPkg = Boolean(user.activePackages?.length);
              const pred = user.returnPrediction;
              const predColor = pred?.color ?? '#9ca3af';
              const predLabel = pred?.label ?? 'Nessun dato';

              return (
                <div
                  key={user.id}
                  className="group relative grid grid-cols-[40px_1fr_auto] items-center gap-3 px-6 py-4 transition-all duration-200 hover:bg-surface-hover/30 sm:grid-cols-[40px_2.2fr_1.4fr_116px] sm:gap-5"
                >
                  {/* Return Prediction Color Indicator line */}
                  <div
                    className="absolute bottom-0 left-0 top-0 w-[3px] transition-all group-hover:w-[4px]"
                    style={{ backgroundColor: predColor }}
                  />

                  {/* Avatar */}
                  <div className="flex h-10 w-10 shrink-0 select-none items-center justify-center overflow-hidden rounded-full border border-surface-border bg-background-tertiary shadow-sm">
                    {user.avatarPath ? (
                      <img src={user.avatarPath} alt="" className="h-10 w-10 object-cover" />
                    ) : (
                      <span className="text-xs font-bold uppercase text-foreground-muted">
                        {(user.firstName || 'C')[0]}
                        {(user.lastName || '')[0]}
                      </span>
                    )}
                  </div>

                  {/* Main Info & Sub-line */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/clients/${user.id}`}
                        className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary"
                      >
                        {user.fullName}
                      </Link>
                      {user.clientCode && (
                        <span className="inline-flex items-center rounded border border-surface-border/80 bg-surface-active/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground-muted">
                          #{user.clientCode}
                        </span>
                      )}
                      {hasPkg &&
                        user.activePackages.map((pkg) => {
                          const c = pkg.color || '#6366f1';
                          const entriesText =
                            pkg.remainingEntries != null
                              ? ` (${pkg.remainingEntries}${pkg.totalEntries ? `/${pkg.totalEntries}` : ''})`
                              : '';
                          return (
                            <span
                              key={pkg.id}
                              className="inline-flex select-none items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium shadow-sm"
                              style={{
                                backgroundColor: `${c}18`,
                                borderColor: `${c}44`,
                                color: c,
                              }}
                            >
                              <span
                                className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] border border-white/20 shadow-sm"
                                style={{ backgroundColor: c }}
                              />
                              <span>{pkg.name}</span>
                              {entriesText && <span className="font-bold opacity-90">{entriesText}</span>}
                            </span>
                          );
                        })}
                    </div>

                    <p className="flex items-center gap-1.5 truncate text-xs text-foreground-subtle">
                      {user.email && user.email.includes('@') ? (
                        <Mail className="h-3.5 w-3.5 text-foreground-subtle/70" />
                      ) : user.phone ? (
                        <Phone className="h-3.5 w-3.5 text-foreground-subtle/70" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-foreground-subtle/50" />
                      )}
                      <span>{user.email || user.phone || 'Nessun recapito'}</span>
                    </p>

                    {/* Sub-line: 5 colored squares + last access */}
                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <div
                        className="inline-flex shrink-0 items-center gap-2 rounded border border-surface-border bg-background-tertiary/60 px-2.5 py-1 text-[11px]"
                        title={pred ? `Probabilità di ritorno: ${pred.score}%` : ''}
                      >
                        <div className="flex items-center gap-0.5">
                          {PREDICTION_COLORS.map((c, idx) => {
                            const active = pred ? idx + 1 <= pred.activeBlocks : false;
                            return (
                              <span
                                key={idx}
                                className="inline-block h-2.5 w-2.5 rounded-[2px] border transition-all"
                                style={
                                  active
                                    ? {
                                        backgroundColor: c,
                                        borderColor: c,
                                        boxShadow: `0 0 5px ${c}66`,
                                      }
                                    : {
                                        backgroundColor: 'rgba(255,255,255,0.05)',
                                        borderColor: 'rgba(255,255,255,0.1)',
                                        opacity: 0.25,
                                      }
                                }
                              />
                            );
                          })}
                        </div>
                        <span className="text-[11px] font-semibold tracking-wide" style={{ color: predColor }}>
                          {predLabel}
                        </span>
                      </div>

                      <div className="inline-flex shrink-0 items-center gap-1 text-[11px] text-foreground-subtle">
                        <History className="h-3.5 w-3.5 text-foreground-subtle/80" />
                        <span>
                          Ultimo ingresso:{' '}
                          <strong className="font-medium text-foreground-muted">
                            {user.timeAgoText || 'Mai venuto'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Badges Column */}
                  <div className="hidden shrink-0 flex-wrap items-center justify-end gap-2 sm:flex">
                    {user.certStatus === 'VALID' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                        <Award className="h-3 w-3" />
                        Cert. Valido
                      </span>
                    ) : user.certStatus === 'EXPIRING_SOON' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                        <AlertTriangle className="h-3 w-3" />
                        Cert. Scadenza
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-400">
                        <AlertCircle className="h-3 w-3" />
                        Cert. Scaduto
                      </span>
                    )}

                    {user.hasActiveSubscription ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Abbonato
                      </span>
                    ) : hasPkg ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                        Pacchetto
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                        Scaduto
                      </span>
                    )}

                    {user.nfcTagUid ? (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] text-primary"
                        title="Codice Tag NFC"
                      >
                        <Contact className="h-3 w-3" />
                        NFC: {user.nfcTagUid}
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-surface-border bg-surface-active px-2.5 py-0.5 font-mono text-[11px] text-foreground-muted"
                        title="Codice Cliente"
                      >
                        <Hash className="h-3 w-3" />
                        Cod: {user.clientCode ?? '-'}
                      </span>
                    )}
                  </div>

                  {/* Action Column */}
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawerMember(user);
                      }}
                      className="rounded-lg p-2 text-foreground-muted transition-all hover:bg-primary/10 hover:text-primary"
                      title="Anteprima rapida"
                    >
                      <PanelRight className="h-4 w-4" />
                    </button>
                    <Link
                      to={`/clients/${user.id}`}
                      className="rounded-lg p-2 text-foreground-muted transition-all hover:bg-surface-active hover:text-foreground"
                      title="Apri scheda cliente"
                    >
                      <Eye className="h-4 w-4" />
                    </Link>

                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setOpenMenuId((cur) => (cur === user.id ? null : user.id))}
                        className="rounded-lg p-2 text-foreground-muted transition-all hover:bg-surface-active hover:text-foreground"
                        title="Altre opzioni"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>

                      {openMenuId === user.id && (
                        <div className="absolute right-0 top-full z-50 mt-1.5 w-48 animate-slide-up rounded-xl border border-surface-border bg-surface py-1.5 shadow-2xl">
                          <Link
                            to={`/clients/${user.id}`}
                            className="flex items-center gap-2 px-3.5 py-2.5 text-xs text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground"
                          >
                            <UserCheck className="h-4 w-4 text-foreground-muted/80" />
                            Vedi Scheda
                          </Link>
                          {user.nfcTagUid && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setRemoveNfcTarget(user);
                              }}
                              className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs text-danger transition-colors hover:bg-danger-bg/50"
                            >
                              <Tag className="h-4 w-4 text-danger/80" />
                              Cancella Tag NFC
                            </button>
                          )}
                          <PermissionGuard permission="USER_DELETE">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setDeleteTarget(user);
                              }}
                              className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs text-danger transition-colors hover:bg-danger-bg/50"
                            >
                              <UserX className="h-4 w-4 text-danger/80" />
                              Disattiva Cliente
                            </button>
                          </PermissionGuard>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Controls inside table card */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-surface-border bg-surface-hover/10 px-6 py-3.5">
            <p className="text-xs tabular-nums text-foreground-muted">
              Pagina {page + 1} di {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="btn-ghost flex items-center gap-1 rounded-lg border border-surface-border px-3.5 py-1.5 text-xs transition-all duration-150 hover:bg-surface-active hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Precedente</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="btn-ghost flex items-center gap-1 rounded-lg border border-surface-border px-3.5 py-1.5 text-xs transition-all duration-150 hover:bg-surface-active hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
              >
                <span className="hidden sm:inline">Successiva</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Quick Preview Drawer */}
      {drawerMember && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-background/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Anteprima cliente"
          onClick={() => setDrawerMember(null)}
        >
          <div
            className="flex h-full w-full max-w-md animate-slide-in flex-col border-l border-white/[0.08] bg-surface shadow-card-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-surface-border bg-background-secondary/60 px-6 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/15 text-sm font-bold text-primary">
                  {(drawerMember.firstName?.[0] ?? '') + (drawerMember.lastName?.[0] ?? '') || '?'}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-foreground">{drawerMember.fullName}</h2>
                  <p className="truncate font-mono text-xs text-foreground-subtle">
                    {drawerMember.clientCode ? `#${drawerMember.clientCode}` : 'Nessun codice'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerMember(null)}
                className="inline-flex size-9 items-center justify-center rounded-lg text-foreground-muted hover:bg-surface-active hover:text-foreground"
                aria-label="Chiudi anteprima"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-surface-border bg-background-secondary/70 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">Ultimo ingresso</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {drawerMember.timeAgoText || 'Mai venuto'}
                  </p>
                </div>
                <div className="rounded-xl border border-surface-border bg-background-secondary/70 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">Tag NFC</p>
                  <p className="mt-1 truncate font-mono text-xs text-foreground">
                    {drawerMember.nfcTagUid || 'Non associato'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-foreground-subtle">Contatti</p>
                <div className="space-y-2 rounded-xl border border-surface-border bg-background-secondary/50 p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-foreground-muted">Email</span>
                    <span className="truncate font-medium text-foreground">{drawerMember.email || '-'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-foreground-muted">Telefono</span>
                    <span className="font-mono text-foreground">{drawerMember.phone || '-'}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-foreground-subtle">
                  Pacchetti &amp; Ingressi
                </p>
                <div className="space-y-2">
                  {drawerMember.activePackages?.length ? (
                    drawerMember.activePackages.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg border border-surface-border bg-background-secondary px-3 py-2"
                      >
                        <span className="text-xs font-medium text-foreground">{p.name}</span>
                        <span className="font-mono text-xs text-primary">
                          {p.remainingEntries != null
                            ? `${p.remainingEntries}${p.totalEntries ? `/${p.totalEntries}` : ''} ingr.`
                            : 'Attivo'}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-foreground-subtle">Nessun pacchetto attivo</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 border-t border-surface-border bg-background-secondary/60 p-4">
              <Link to="/payments" className="btn-secondary flex-1 text-xs">
                <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
                <span>Cassa</span>
              </Link>
              <Link to={`/clients/${drawerMember.id}`} className="btn-primary flex-1 text-xs">
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Apri Scheda</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Disattivare questo cliente?"
        description={deleteTarget ? `Cliente: ${deleteTarget.fullName}` : undefined}
        confirmLabel="Sì, disattiva"
        destructive
        loading={deleteMember.isPending}
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={Boolean(removeNfcTarget)}
        onOpenChange={(open) => !open && setRemoveNfcTarget(null)}
        title="Dissociare tag NFC?"
        description={
          removeNfcTarget
            ? `Sei sicuro di voler cancellare e dissociare il tag NFC (${removeNfcTarget.nfcTagUid}) per ${removeNfcTarget.fullName}?`
            : undefined
        }
        confirmLabel="Sì, dissocia"
        destructive
        loading={removeNfcMutation.isPending}
        onConfirm={() => {
          if (removeNfcTarget) removeNfcMutation.mutate(removeNfcTarget.id);
        }}
      />
    </div>
  );
}
