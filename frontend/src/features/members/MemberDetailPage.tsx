import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  ClipboardList,
  CreditCard,
  FileDown,
  FolderOpen,
  Pencil,
  Plus,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { triggerBlobDownload } from '@core/utils/format';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { membersApi } from './api';
import { useMember, useMemberDossier } from './hooks';
import type { DossierProgress } from './types';
import { memberDetailApi, type MemberSubscription } from './detail/api';
import { MemberLeftSidebar } from './detail/MemberLeftSidebar';
import { MemberFinanceTab } from './detail/MemberFinanceTab';
import { MemberDossierTab } from './detail/MemberDossierTab';
import { MemberDocsTab } from './detail/MemberDocsTab';
import {
  AssignSubscriptionModal,
  CertModal,
  DeleteSubscriptionModal,
  DocsModal,
  EditClientModal,
  EditSubscriptionModal,
  MonitoringModal,
  NfcModal,
  ProgramModal,
  StopAndGoModal,
  VoucherModal,
} from './detail/MemberDetailModals';

export function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();

  const { data: member, isLoading } = useMember(id);
  const { data: dossier } = useMemberDossier(id);

  const subscriptionsQuery = useQuery({
    queryKey: ['members', 'subscriptions', id],
    queryFn: () => memberDetailApi.getSubscriptions(id!),
    enabled: Boolean(id),
  });

  const paymentsQuery = useQuery({
    queryKey: ['members', 'payments', id],
    queryFn: () => memberDetailApi.getPayments(id!),
    enabled: Boolean(id),
  });

  const vouchersQuery = useQuery({
    queryKey: ['members', 'vouchers', id],
    queryFn: () => memberDetailApi.getVouchers(id!),
    enabled: Boolean(id),
  });

  const accessesQuery = useQuery({
    queryKey: ['members', 'accesses', id],
    queryFn: () => memberDetailApi.getAccesses(id!),
    enabled: Boolean(id),
  });

  const [tab, setTab] = useState<'finance' | 'dossier' | 'docs'>('finance');

  // Modals
  const [editOpen, setEditOpen] = useState(false);
  const [assignSubOpen, setAssignSubOpen] = useState(false);
  const [editSubTarget, setEditSubTarget] = useState<MemberSubscription | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<MemberSubscription | null>(null);
  const [stopGoTarget, setStopGoTarget] = useState<MemberSubscription | null>(null);
  const [nfcOpen, setNfcOpen] = useState(false);
  const [removeNfcConfirm, setRemoveNfcConfirm] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [monitoringOpen, setMonitoringOpen] = useState(false);
  const [editingMonitoring, setEditingMonitoring] = useState<DossierProgress | null>(null);
  const [programOpen, setProgramOpen] = useState(false);

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ['members'] });
  };

  if (isLoading) {
    return <div className="h-44 animate-pulse rounded-xl bg-surface-hover/60" />;
  }

  if (!member) {
    return (
      <div className="card p-6 text-center">
        <p className="text-sm text-foreground-muted">Cliente non trovato.</p>
        <Link to="/clients" className="btn-secondary mt-4 inline-flex">
          Torna ai clienti
        </Link>
      </div>
    );
  }

  const handleDownloadSheet = async () => {
    try {
      const blob = await membersApi.downloadSheetPdf(member.id);
      triggerBlobDownload(blob, `scheda-${member.clientCode ?? member.id}.pdf`);
    } catch {
      toast.error('Errore download scheda PDF');
    }
  };

  const handleRemoveNfc = async () => {
    try {
      await memberDetailApi.removeNfc(member.id);
      toast.success('Tag NFC rimosso');
      setRemoveNfcConfirm(false);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore rimozione NFC');
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Profile Hero Header */}
      <div className="card border border-surface-border bg-surface p-4 shadow-card sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-3.5">
            <Link
              to="/clients"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-background-secondary text-foreground-muted transition-colors hover:bg-surface-hover hover:text-foreground"
              title="Torna ai clienti"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-primary/30 bg-primary/15 font-display text-base font-bold text-primary shadow-subtle">
              {member.avatarPath ? (
                <img src={member.avatarPath} alt="" className="h-full w-full object-cover" />
              ) : (
                `${member.firstName?.[0] ?? ''}${member.lastName?.[0] ?? ''}`.toUpperCase() || 'C'
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {member.fullName}
                </h1>
                {member.clientCode && (
                  <span className="rounded-md border border-surface-border bg-surface-subtle px-2 py-0.5 font-mono text-xs text-foreground-muted">
                    #{member.clientCode}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(member.activePackages ?? []).map((pkg) => {
                  const c = pkg.color || '#6366f1';
                  return (
                    <span
                      key={pkg.id}
                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium"
                      style={{ backgroundColor: `${c}18`, borderColor: `${c}44`, color: c }}
                    >
                      {pkg.name}
                      {pkg.remainingEntries != null ? ` (${pkg.remainingEntries}/${pkg.totalEntries ?? '?'})` : ''}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadSheet()}
              className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs flex items-center gap-1.5"
            >
              <FileDown className="h-3.5 w-3.5 text-foreground-muted" />
              <span className="hidden sm:inline">Scheda PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs flex items-center gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5 text-primary" />
              <span>Modifica</span>
            </button>

            <button
              type="button"
              onClick={() => setNfcOpen(true)}
              className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs flex items-center gap-1.5"
            >
              <BadgeCheck className="h-3.5 w-3.5 text-sky-400" />
              <span>{member.nfcTagUid ? 'Cambia NFC' : 'Assegna NFC'}</span>
            </button>

            {member.nfcTagUid && (
              <button
                type="button"
                onClick={() => setRemoveNfcConfirm(true)}
                className="btn-ghost !min-h-9 !px-3 !py-1.5 !text-xs flex items-center gap-1.5 border border-danger/25 text-danger hover:bg-danger/10"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>Cancella NFC</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAssignSubOpen(true)}
              className="btn-primary !min-h-9 !px-3.5 !py-1.5 !text-xs flex items-center gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nuovo Abbonamento</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-6">
        <MemberLeftSidebar
          member={member}
          accesses={accessesQuery.data ?? []}
          onManageCert={() => setCertOpen(true)}
          onRemoveNfc={() => setRemoveNfcConfirm(true)}
        />

        {/* RIGHT COLUMN */}
        <div className="min-w-0 space-y-5 lg:col-span-8">
          {/* Tab Bar */}
          <div className="card flex flex-wrap items-center gap-1.5 p-1.5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'finance'}
              onClick={() => setTab('finance')}
              className={`flex min-w-[140px] flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 ${
                tab === 'finance'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Abbonamenti &amp; Cassa</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'dossier'}
              onClick={() => setTab('dossier')}
              className={`flex min-w-[140px] flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 ${
                tab === 'dossier'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>Dossier &amp; Allenamento</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'docs'}
              onClick={() => setTab('docs')}
              className={`flex min-w-[120px] flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-150 ${
                tab === 'docs'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-foreground-muted hover:bg-surface-hover hover:text-foreground'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Documenti</span>
            </button>
          </div>

          {tab === 'finance' && (
            <MemberFinanceTab
              subscriptions={subscriptionsQuery.data ?? []}
              payments={paymentsQuery.data ?? []}
              vouchers={vouchersQuery.data ?? []}
              onEditSubscription={setEditSubTarget}
              onDeleteSubscription={setDeleteSubTarget}
              onStopAndGo={setStopGoTarget}
              onAddVoucher={() => setVoucherOpen(true)}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'dossier' && (
            <MemberDossierTab
              userId={member.id}
              dossier={dossier}
              onAddMonitoring={() => {
                setEditingMonitoring(null);
                setMonitoringOpen(true);
              }}
              onEditMonitoring={(item) => {
                setEditingMonitoring(item);
                setMonitoringOpen(true);
              }}
              onAddProgram={() => setProgramOpen(true)}
              onRefresh={refreshAll}
            />
          )}

          {tab === 'docs' && (
            <MemberDocsTab
              member={member}
              documents={dossier?.documents ?? []}
              onManageDocs={() => setDocsOpen(true)}
              onRefresh={refreshAll}
            />
          )}
        </div>
      </div>

      {/* Modals */}
      <EditClientModal open={editOpen} onOpenChange={setEditOpen} member={member} onSuccess={refreshAll} />
      <AssignSubscriptionModal
        open={assignSubOpen}
        onOpenChange={setAssignSubOpen}
        userId={member.id}
        vouchers={vouchersQuery.data ?? []}
        onSuccess={refreshAll}
      />
      <EditSubscriptionModal sub={editSubTarget} onClose={() => setEditSubTarget(null)} onSuccess={refreshAll} />
      <DeleteSubscriptionModal sub={deleteSubTarget} onClose={() => setDeleteSubTarget(null)} onSuccess={refreshAll} />
      <StopAndGoModal sub={stopGoTarget} onClose={() => setStopGoTarget(null)} onSuccess={refreshAll} />
      <NfcModal open={nfcOpen} onOpenChange={setNfcOpen} member={member} onSuccess={refreshAll} />
      <CertModal open={certOpen} onOpenChange={setCertOpen} member={member} onSuccess={refreshAll} />
      <DocsModal open={docsOpen} onOpenChange={setDocsOpen} userId={member.id} onSuccess={refreshAll} />
      <VoucherModal open={voucherOpen} onOpenChange={setVoucherOpen} userId={member.id} onSuccess={refreshAll} />
      <MonitoringModal
        open={monitoringOpen}
        onOpenChange={setMonitoringOpen}
        userId={member.id}
        editing={editingMonitoring}
        onSuccess={refreshAll}
      />
      <ProgramModal open={programOpen} onOpenChange={setProgramOpen} userId={member.id} onSuccess={refreshAll} />

      <ConfirmDialog
        open={removeNfcConfirm}
        onOpenChange={setRemoveNfcConfirm}
        title="Rimuovere il Tag NFC?"
        description={`Dissociare il tag NFC (${member.nfcTagUid}) da ${member.fullName}?`}
        confirmLabel="Sì, rimuovi"
        destructive
        onConfirm={handleRemoveNfc}
      />
    </div>
  );
}
