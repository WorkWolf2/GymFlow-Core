import {
  Calendar,
  CalendarClock,
  DoorOpen,
  FileText,
  Fingerprint,
  HeartPulse,
  History,
  IdCard,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { formatDate, formatDateTime } from '@core/utils/format';
import type { AccessLogItem } from '@features/dashboard/types';
import type { Member } from '../types';

const PREDICTION_COLORS = ['#ef4444', '#f97316', '#eab308', '#84cc16', '#10b981'];

interface MemberLeftSidebarProps {
  member: Member;
  accesses: AccessLogItem[];
  onManageCert: () => void;
  onRemoveNfc: () => void;
}

export function MemberLeftSidebar({
  member,
  accesses,
  onManageCert,
  onRemoveNfc,
}: MemberLeftSidebarProps) {
  const pred = member.returnPrediction;
  const predColor = pred?.color ?? '#9ca3af';

  const certBadge =
    member.certStatus === 'VALID'
      ? { label: 'VALIDO', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' }
      : member.certStatus === 'EXPIRING_SOON'
        ? { label: 'IN SCADENZA', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' }
        : member.certStatus === 'EXPIRED'
          ? { label: 'SCADUTO', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' }
          : { label: 'ASSENTE', cls: 'bg-surface-active text-foreground-muted border-surface-border' };

  return (
    <aside className="space-y-5 lg:sticky lg:top-4 lg:col-span-4">
      {/* Identikit Cliente */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-foreground-subtle">Identikit Cliente</h2>
          <IdCard className="h-4 w-4 text-foreground-subtle" />
        </div>
        <div className="space-y-2 p-3.5">
          <div className="flex items-center gap-3 rounded-lg border border-surface-border/70 bg-background-secondary/70 p-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/20 bg-sky-500/10 text-sky-400">
              <Phone className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">Telefono</span>
              <span className="block truncate text-xs font-medium text-foreground">{member.phone || '—'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-surface-border/70 bg-background-secondary/70 p-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <Mail className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">Email</span>
              <span className="block truncate text-xs font-medium text-foreground">{member.email || '—'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-surface-border/70 bg-background-secondary/70 p-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400">
              <Calendar className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">Nascita</span>
              <span className="block truncate text-xs font-medium text-foreground">
                {member.birthDate ? formatDate(member.birthDate) : '—'}
                {member.birthPlace ? ` · ${member.birthPlace}${member.birthProvince ? ` (${member.birthProvince})` : ''}` : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-surface-border/70 bg-background-secondary/70 p-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
              <Fingerprint className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">
                Codice Fiscale
              </span>
              <span className="block truncate font-mono text-xs font-medium uppercase tracking-wide text-foreground">
                {member.fiscalCode || '—'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-surface-border/70 bg-background-secondary/70 p-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400">
              <MapPin className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">
                Indirizzo
              </span>
              <span className="block truncate text-xs font-medium text-foreground">{member.address || '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Certificato Medico */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <HeartPulse className="h-4 w-4 text-rose-400" />
            <h2 className="text-sm font-semibold text-foreground">Certificato Medico</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${certBadge.cls}`}>
              {certBadge.label}
            </span>
            <button
              type="button"
              onClick={onManageCert}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Gestisci
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs leading-relaxed text-foreground-muted">
            {member.certExpiryDate ? (
              <>
                Scadenza: <strong className="text-foreground">{formatDate(member.certExpiryDate)}</strong>
                {member.certIssuedDate && <> · Emesso il {formatDate(member.certIssuedDate)}</>}
              </>
            ) : (
              'Nessun certificato registrato'
            )}
          </p>
          {member.certFilePath && (
            <a
              href={member.certFilePath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-all hover:bg-primary/20"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Visualizza Certificato</span>
            </a>
          )}
        </div>
      </div>

      {/* Accesso e Presenze + Algoritmo Predittivo */}
      <div className="card flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <DoorOpen className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Accesso e Presenze</h2>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-mono text-[11px] text-foreground-muted">
              {member.nfcTagUid || 'Nessun tag'}
            </span>
            {member.nfcTagUid && (
              <button
                type="button"
                onClick={onRemoveNfc}
                className="shrink-0 rounded p-1 text-foreground-muted transition-colors hover:bg-danger/10 hover:text-danger"
                title="Cancella / Rimuovi Tag NFC"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-surface-border bg-background-secondary/70 p-3">
            <div>
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">
                Ultimo ingresso
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">
                  {member.lastAccessTime ? formatDateTime(member.lastAccessTime) : 'Mai'}
                </span>
              </div>
            </div>
            <div>
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-foreground-subtle">
                Assenza
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <History className="h-3.5 w-3.5 shrink-0 text-foreground-muted" />
                <span className="truncate text-foreground">{member.timeAgoText || 'Mai venuto'}</span>
              </div>
            </div>
          </div>

          {/* Algoritmo Predittivo */}
          <div className="space-y-2.5 rounded-xl border border-surface-border bg-surface-subtle/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
                  Ritorno Previsto
                </span>
              </div>
              <span
                className="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  color: predColor,
                  borderColor: `${predColor}40`,
                  backgroundColor: `${predColor}15`,
                }}
              >
                {pred?.label ?? 'Nessun dato'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 pt-0.5">
              {PREDICTION_COLORS.map((c, idx) => {
                const active = pred ? idx + 1 <= pred.activeBlocks : false;
                return (
                  <div
                    key={idx}
                    className="flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold shadow-sm transition-all duration-300"
                    style={
                      active
                        ? { backgroundColor: `${c}22`, borderColor: c, color: c }
                        : {
                            backgroundColor: 'rgba(255,255,255,0.04)',
                            borderColor: 'rgba(255,255,255,0.08)',
                            color: '#6b7280',
                            opacity: 0.45,
                          }
                    }
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>

            <div className="border-t border-surface-border/60 pt-2 text-xs text-foreground-muted">
              <div className="flex items-center justify-between font-medium">
                <span className="text-[11px]">Indice fidelizzazione:</span>
                <span className="font-bold tabular-nums text-foreground">{pred?.score ?? 0}%</span>
              </div>
            </div>
          </div>

          {/* Storico Accessi Recenti */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">
                Storico ingressi
              </span>
              <span className="text-[11px] font-medium tabular-nums text-foreground-muted">
                {accesses.length}
              </span>
            </div>
            <div className="max-h-[180px] divide-y divide-surface-border overflow-y-auto rounded-lg border border-surface-border text-xs">
              {accesses.length ? (
                accesses.slice(0, 10).map((a) => (
                  <div key={a.id} className="flex items-center justify-between px-3 py-2">
                    <span className="tabular-nums text-foreground-muted">{formatDateTime(a.accessTime)}</span>
                    <span className={a.granted ? 'font-semibold text-emerald-400' : 'font-semibold text-danger'}>
                      {a.granted ? 'Consentito' : a.denialReason ?? 'Negato'}
                    </span>
                  </div>
                ))
              ) : (
                <p className="p-3 text-center text-foreground-subtle">Nessun ingresso registrato</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
