import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowDownLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  DoorOpen,
  FileBadge2,
  Mail,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { httpClient, ApiError } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Input } from '@core/components/ui/input';
import { formatCurrency, formatDate, formatDateTime } from '@core/utils/format';
import { useDashboardData } from './hooks';

const METHOD_COLORS: Record<string, string> = {
  CASH: '#22c55e',
  CARD: '#6366f1',
  TRANSFER: '#38bdf8',
  VOUCHER: '#fbbf24',
};

const METHOD_LABELS: Record<string, string> = {
  CASH: 'Contanti',
  CARD: 'Carta',
  TRANSFER: 'Bonifico',
  VOUCHER: 'Voucher',
};

const DAY_NAMES_IT: Record<string, string> = {
  MONDAY: 'Lunedì',
  TUESDAY: 'Martedì',
  WEDNESDAY: 'Mercoledì',
  THURSDAY: 'Giovedì',
  FRIDAY: 'Venerdì',
  SATURDAY: 'Sabato',
  SUNDAY: 'Domenica',
};

const DEFAULT_EXP_TEMPLATES = {
  sub: {
    subject: 'Avviso abbonamento in scadenza - GymFlow',
    body: 'Ciao {name},<br><br>ti ricordiamo che il tuo abbonamento scadrà il <strong>{expiryDate}</strong>.<br><br>Passa in reception per il rinnovo.<br><br>Lo staff di GymFlow',
  },
  cert: {
    subject: 'Scadenza certificato medico - GymFlow',
    body: 'Ciao {name},<br><br>ti ricordiamo che il tuo certificato medico scadrà il <strong>{expiryDate}</strong>.<br><br>Consegna il certificato aggiornato in reception prima della scadenza.<br><br>Lo staff di GymFlow',
  },
};

function applyExpiryDate(text: string, dateLabel: string): string {
  return (text || '')
    .replace(/\{expiryDate\}/g, dateLabel)
    .replace(/\{dataScadenza\}/g, dateLabel)
    .replace(/\{data_scadenza\}/g, dateLabel)
    .replace(/\{scadenza\}/g, dateLabel);
}

export function DashboardPage() {
  const qc = useQueryClient();
  const {
    summary,
    analytics,
    expiringSubscriptions,
    expiringCertificates,
    unpaidSubscriptions,
    recentAccesses,
  } = useDashboardData();

  const [expiringModal, setExpiringModal] = useState<'subs' | 'certs' | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [unpaidMethods, setUnpaidMethods] = useState<Record<string, string>>({});
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});
  const [remindingId, setRemindingId] = useState<string | null>(null);

  const expTemplatesQuery = useQuery({
    queryKey: ['settings', 'expiration-templates'],
    queryFn: () =>
      httpClient.get<Array<{ id: string; subject: string; body: string }>>(
        '/api/gym/settings/expiration-templates',
      ),
  });

  const expTemplates = useMemo(() => {
    const map = { ...DEFAULT_EXP_TEMPLATES };
    for (const t of expTemplatesQuery.data ?? []) {
      if (t.id === 'subscription-expiration') map.sub = t;
      if (t.id === 'certificate-expiration') map.cert = t;
    }
    return map;
  }, [expTemplatesQuery.data]);

  const markPaidMutation = useMutation({
    mutationFn: ({ subscriptionId, paymentMethod }: { subscriptionId: string; paymentMethod: string }) =>
      httpClient.patch(`/api/subscriptions/${subscriptionId}/paid`, { paid: true, paymentMethod }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Abbonamento segnato come saldato');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore aggiornamento'),
  });

  async function handleSendReminder(userId: string, dateLabel: string, type: 'sub' | 'cert') {
    setRemindingId(userId);
    try {
      const tmpl = type === 'sub' ? expTemplates.sub : expTemplates.cert;
      await httpClient.post('/api/emails/send', {
        userId,
        subject: applyExpiryDate(tmpl.subject, dateLabel),
        body: applyExpiryDate(tmpl.body, dateLabel),
        expiryDate: dateLabel,
      });
      toast.success('Email inviata con successo');
      setRemindedIds((prev) => ({ ...prev, [userId]: true }));
    } catch {
      toast.error("Errore durante l'invio della mail. Verifica l'email cliente e la configurazione SMTP.");
    } finally {
      setRemindingId(null);
    }
  }

  const s = summary.data;
  const a = analytics.data;

  const unpaidList = unpaidSubscriptions.data ?? [];
  const unpaidTotal = useMemo(
    () => unpaidList.reduce((acc, item) => acc + (Number(item.price) || 0), 0),
    [unpaidList],
  );

  const paymentMethods = useMemo(() => {
    const pctMap = a?.payments?.percentageByMethod ?? {};
    const amtMap = a?.payments?.amountByMethod ?? {};
    return Object.entries(pctMap).map(([method, pct]) => ({
      method,
      label: METHOD_LABELS[method] ?? method,
      pct: Number(pct) || 0,
      amount: Number(amtMap[method]) || 0,
      color: METHOD_COLORS[method] ?? '#818cf8',
    }));
  }, [a]);

  const dominantPct = useMemo(() => {
    if (!paymentMethods.length) return '—';
    const top = [...paymentMethods].sort((x, y) => y.pct - x.pct)[0];
    return top ? `${Math.round(top.pct)}%` : '—';
  }, [paymentMethods]);

  const modalItems = useMemo(() => {
    const raw =
      expiringModal === 'subs'
        ? (expiringSubscriptions.data ?? [])
        : (expiringCertificates.data ?? []);
    const q = modalSearch.trim().toLowerCase();
    return q ? raw.filter((x) => x.userFullName.toLowerCase().includes(q)) : raw;
  }, [expiringModal, expiringSubscriptions.data, expiringCertificates.data, modalSearch]);

  const showSubsAlert = (s?.expiringSubscriptions ?? 0) > 0;
  const showCertsAlert = (s?.expiringCerts ?? 0) > 0;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* HEADER */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Panoramica Generale</h1>
          <p className="page-subtitle">Monitoraggio in tempo reale di tornelli, cassa e andamento mensile</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/clients/new" className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs">
            <UserPlus className="h-3.5 w-3.5 text-primary" />
            <span>Nuovo Cliente</span>
          </Link>
          <Link to="/payments" className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs">
            <CreditCard className="h-3.5 w-3.5 text-emerald-400" />
            <span>Cassa</span>
          </Link>
          <Link to="/accesses" className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs">
            <DoorOpen className="h-3.5 w-3.5 text-sky-400" />
            <span>Tornelli</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground-muted">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
            Live
          </span>
        </div>
      </div>

      {/* PRIMARY KPI STRIP */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card flex flex-col justify-between p-4 transition-all duration-200 hover:border-primary/30 hover:shadow-card-hover sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Clienti attivi</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <p className="stat-value">{s ? s.activeUsers : '—'}</p>
              <p className="mt-0.5 text-[11px] text-foreground-subtle">Iscritti regolari</p>
            </div>
            {a && (
              <span className="text-right text-[11px] font-medium tabular-nums text-foreground-subtle">
                +{a.customers.newMembers} nuovi
              </span>
            )}
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 transition-all duration-200 hover:border-emerald-500/30 hover:shadow-card-hover sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Accessi oggi</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
              <DoorOpen className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <p className="stat-value">{s ? s.accessesToday : '—'}</p>
              <p className="mt-0.5 text-[11px] text-foreground-subtle">Transiti tornello</p>
            </div>
            {s && s.deniedToday > 0 && (
              <Badge variant="destructive" className="!text-[10px]">
                {s.deniedToday} negati
              </Badge>
            )}
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 transition-all duration-200 hover:border-primary/30 hover:shadow-card-hover sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Incassi oggi</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="stat-value">{s ? formatCurrency(s.todayRevenue) : '—'}</p>
            <p className="mt-0.5 text-[11px] text-foreground-subtle">Entrate giornaliere</p>
          </div>
        </div>

        <div className="card flex flex-col justify-between p-4 transition-all duration-200 hover:border-danger/30 hover:shadow-card-hover sm:p-5">
          <div className="flex items-center justify-between">
            <span className="stat-label">Rinnovi (7 gg)</span>
            <div className="flex size-8 items-center justify-center rounded-lg border border-warning/20 bg-warning/10 text-warning">
              <RefreshCw className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="stat-value">{a ? a.forecast.subscriptionsExpiringIn7Days : s?.expiringSubscriptions ?? '—'}</p>
            <p className="mt-0.5 text-[11px] tabular-nums text-foreground-subtle">
              {a ? `Valore a rischio: ${formatCurrency(a.forecast.renewalValueAtRisk)}` : 'In scadenza'}
            </p>
          </div>
        </div>
      </div>

      {/* ALERTS */}
      {(showSubsAlert || showCertsAlert) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          {showSubsAlert && (
            <button
              type="button"
              onClick={() => {
                setModalSearch('');
                setExpiringModal('subs');
              }}
              className="card flex w-full cursor-pointer items-center justify-between gap-3.5 border-warning/25 p-4 text-left transition-all duration-150 hover:border-warning/50 hover:bg-warning/[0.04] active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning/10 text-warning">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    <span className="font-bold tabular-nums text-warning">{s?.expiringSubscriptions}</span> abbonamenti in scadenza
                  </p>
                  <p className="mt-0.5 text-xs text-foreground-muted">Prossimi 7 giorni &bull; Gestisci o invia sollecito</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-foreground-subtle" />
            </button>
          )}

          {showCertsAlert && (
            <button
              type="button"
              onClick={() => {
                setModalSearch('');
                setExpiringModal('certs');
              }}
              className="card flex w-full cursor-pointer items-center justify-between gap-3.5 border-danger/25 p-4 text-left transition-all duration-150 hover:border-danger/50 hover:bg-danger/[0.04] active:scale-[0.99]"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-danger/25 bg-danger/10 text-danger">
                  <FileBadge2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    <span className="font-bold tabular-nums text-danger">{s?.expiringCerts}</span> certificati in scadenza
                  </p>
                  <p className="mt-0.5 text-xs text-foreground-muted">Entro 30 giorni &bull; Invia promemoria</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-foreground-subtle" />
            </button>
          )}
        </div>
      )}

      {/* ABBONAMENTI DA SALDARE */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/50 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10 text-amber-400">
              <Wallet className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">Abbonamenti da Saldare</h2>
                <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold tabular-nums text-amber-400">
                  {unpaidList.length}
                </span>
              </div>
              <p className="text-[11px] text-foreground-muted">Quote assegnate con pagamento in sospeso</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-[11px] text-foreground-muted">Totale da incassare:</span>
            <strong className="font-display text-sm font-bold tabular-nums text-amber-400">
              {formatCurrency(unpaidTotal)}
            </strong>
          </div>
        </div>
        <div className="max-h-96 divide-y divide-surface-border overflow-y-auto">
          {unpaidList.length ? (
            unpaidList.map((u) => (
              <div key={u.subscriptionId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-surface-hover/40">
                <div className="min-w-0">
                  <Link to={`/clients/${u.userId}`} className="font-medium text-foreground hover:text-primary hover:underline">
                    {u.userFullName}
                  </Link>
                  <p className="text-xs text-foreground-muted">
                    {u.subscriptionName} · {formatDate(u.startDate)} → {formatDate(u.endDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <Badge variant="warning">{formatCurrency(u.price)}</Badge>
                  <select
                    value={unpaidMethods[u.subscriptionId] ?? 'CASH'}
                    onChange={(e) =>
                      setUnpaidMethods((prev) => ({ ...prev, [u.subscriptionId]: e.target.value }))
                    }
                    className="input !min-h-8 !h-8 !py-1 !px-2 !text-xs w-28"
                    aria-label={`Metodo di pagamento per ${u.userFullName}`}
                  >
                    <option value="CASH">Contanti</option>
                    <option value="CARD">Carta</option>
                    <option value="TRANSFER">Bonifico</option>
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={markPaidMutation.isPending}
                    onClick={() =>
                      markPaidMutation.mutate({
                        subscriptionId: u.subscriptionId,
                        paymentMethod: unpaidMethods[u.subscriptionId] ?? 'CASH',
                      })
                    }
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    Segna Saldato
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-5 py-6 text-center text-xs text-foreground-muted">
              Tutti gli abbonamenti risultano saldati
            </div>
          )}
        </div>
      </div>

      {/* MAIN ANALYTICAL WORKSPACE: 8-col Chart + 4-col Live Turnstile Feed */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="card flex flex-col overflow-hidden lg:col-span-8">
          <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/50 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-foreground">Andamento Economico Mensile</h2>
                <p className="text-[11px] tabular-nums text-foreground-muted">
                  {a
                    ? `Previsione prossimo mese: ${formatCurrency(a.forecast.expectedRevenueNextMonth)}`
                    : 'Calcolo previsione...'}
                </p>
              </div>
            </div>
            {a && (
              <span
                className={`text-xs font-semibold tabular-nums ${
                  a.economics.revenueGrowthPercent >= 0 ? 'text-emerald-400' : 'text-danger'
                }`}
              >
                {a.economics.revenueGrowthPercent >= 0 ? '+' : ''}
                {a.economics.revenueGrowthPercent}% vs mese prec.
              </span>
            )}
          </div>

          <div className="flex-1 p-5">
            <div className="h-60 w-full">
              {a?.monthlyTrend?.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={a.monthlyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="month" stroke="#9ca3af" fontSize={11} />
                    <YAxis stroke="#9ca3af" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#141720',
                        borderColor: 'rgba(255,255,255,0.08)',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="revenue" name="Entrate" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Uscite" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-foreground-muted">
                  Nessun dato economico disponibile
                </div>
              )}
            </div>
          </div>

          {/* Integrated Financial Strip */}
          <div className="grid grid-cols-2 divide-y divide-surface-border border-t border-surface-border bg-background-secondary/50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5 sm:px-5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">
                Entrate mese
              </span>
              <strong className="mt-0.5 block font-display text-base font-bold tabular-nums text-foreground sm:text-lg">
                {a ? formatCurrency(a.economics.revenue) : '—'}
              </strong>
            </div>
            <div className="p-3.5 sm:px-5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">
                Profitto netto
              </span>
              <strong className="mt-0.5 block font-display text-base font-bold tabular-nums text-foreground sm:text-lg">
                {a ? formatCurrency(a.economics.profit) : '—'}
              </strong>
            </div>
            <div className="p-3.5 sm:px-5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">
                Uscite mese
              </span>
              <strong className="mt-0.5 block font-display text-base font-bold tabular-nums text-foreground sm:text-lg">
                {a ? formatCurrency(a.economics.expenses) : '—'}
              </strong>
            </div>
            <div className="p-3.5 sm:px-5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-foreground-subtle">
                Uscite oggi
              </span>
              <strong className="mt-0.5 block font-display text-base font-bold tabular-nums text-foreground sm:text-lg">
                {s ? formatCurrency(s.todayExpenses) : '—'}
              </strong>
            </div>
          </div>
        </div>

        {/* Live Accesses Feed */}
        <div className="card flex flex-col overflow-hidden lg:col-span-4">
          <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/50 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
              <h2 className="text-sm font-semibold tracking-tight text-foreground">Ultimi Accessi Tornello</h2>
            </div>
            <Link to="/accesses" className="text-xs font-semibold text-primary hover:underline">
              Vedi tutti
            </Link>
          </div>
          <div className="max-h-[340px] flex-1 divide-y divide-surface-border overflow-y-auto">
            {recentAccesses.data?.content?.length ? (
              recentAccesses.data.content.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 px-4 py-3">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    {item.granted ? (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <ShieldX className="h-4 w-4 shrink-0 text-danger" />
                    )}
                    <div className="truncate">
                      {item.userId ? (
                        <Link to={`/clients/${item.userId}`} className="truncate text-xs font-medium hover:underline">
                          {item.userFullName}
                        </Link>
                      ) : (
                        <span className="truncate text-xs font-medium">{item.userFullName}</span>
                      )}
                      <div className="text-[11px] text-foreground-muted">{formatDateTime(item.accessTime)}</div>
                    </div>
                  </div>
                  <Badge variant={item.granted ? 'success' : 'destructive'}>
                    {item.granted ? 'OK' : item.denialReason ?? 'Negato'}
                  </Badge>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-xs text-foreground-muted">Nessun accesso recente</div>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM 3-COLUMN ANALYTICS */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Payment Methods Doughnut */}
        <div className="card flex flex-col justify-between p-5">
          <div className="mb-4 flex items-center justify-between border-b border-surface-border/70 pb-3">
            <span className="stat-label">Metodi di pagamento</span>
            <CreditCard className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="my-auto flex items-center gap-5">
            <div className="relative size-32 shrink-0">
              {paymentMethods.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentMethods}
                      dataKey="pct"
                      nameKey="label"
                      innerRadius={38}
                      outerRadius={54}
                      strokeWidth={0}
                    >
                      {paymentMethods.map((entry) => (
                        <Cell key={entry.method} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              ) : null}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[9px] font-bold uppercase tracking-wider text-foreground-subtle">Top</span>
                <span className="font-display text-sm font-bold tabular-nums text-foreground">{dominantPct}</span>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-2 text-xs">
              {paymentMethods.length ? (
                paymentMethods.map((m) => (
                  <div key={m.method} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 truncate text-foreground-muted">
                      <span className="size-2 rounded-full" style={{ backgroundColor: m.color }} />
                      {m.label}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">{Math.round(m.pct)}%</span>
                  </div>
                ))
              ) : (
                <p className="text-foreground-muted">Nessun dato</p>
              )}
            </div>
          </div>
        </div>

        {/* Automatic Insights */}
        <div className="card flex flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-surface-border bg-surface-subtle/50 px-5 py-3.5">
            <span className="stat-label">Insight automatici</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <div className="max-h-56 flex-1 divide-y divide-surface-border overflow-y-auto">
            {a?.insights?.length ? (
              a.insights.map((ins, i) => (
                <div key={i} className="px-5 py-3 text-xs">
                  {ins.title && <div className="font-semibold text-foreground">{ins.title}</div>}
                  <p className="text-foreground-muted">{ins.message}</p>
                </div>
              ))
            ) : (
              <div className="p-5 text-xs text-foreground-muted">Nessun insight disponibile al momento</div>
            )}
          </div>
        </div>

        {/* Attendance & Member Flow */}
        <div className="card space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-surface-border/70 pb-3">
            <span className="stat-label">Frequenza &amp; Clienti</span>
            <Activity className="h-4 w-4 text-sky-400" />
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-3">
              <span className="text-foreground-muted">Ora di punta</span>
              <strong className="tabular-nums text-foreground">{a?.attendance.peakHour ?? '—'}</strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-foreground-muted">Giorno più attivo</span>
              <strong className="text-foreground">
                {a?.attendance.busiestDay ? (DAY_NAMES_IT[a.attendance.busiestDay] ?? a.attendance.busiestDay) : '—'}
              </strong>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-foreground-muted">Visite medie</span>
              <strong className="tabular-nums text-foreground">
                {a ? `${a.attendance.averageVisitsPerMemberPerWeek} / sett` : '—'}
              </strong>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 border-t border-surface-border/70 pt-2 text-center">
            <div className="rounded-lg border border-surface-border bg-background-secondary/70 px-1 py-2">
              <strong className="block font-display text-sm tabular-nums text-success">
                {a?.customers.newMembers ?? '—'}
              </strong>
              <span className="text-[10px] text-foreground-muted">Nuovi</span>
            </div>
            <div className="rounded-lg border border-surface-border bg-background-secondary/70 px-1 py-2">
              <strong className="block font-display text-sm tabular-nums text-foreground">
                {a?.customers.renewals ?? '—'}
              </strong>
              <span className="text-[10px] text-foreground-muted">Rinnovi</span>
            </div>
            <div className="rounded-lg border border-surface-border bg-background-secondary/70 px-1 py-2">
              <strong className="block font-display text-sm tabular-nums text-danger">
                {a?.customers.lostMembers ?? '—'}
              </strong>
              <span className="text-[10px] text-foreground-muted">Persi</span>
            </div>
            <div className="rounded-lg border border-surface-border bg-background-secondary/70 px-1 py-2">
              <strong className="block font-display text-sm tabular-nums text-foreground-muted">
                {a?.customers.inactive ?? '—'}
              </strong>
              <span className="text-[10px] text-foreground-muted">Inattivi</span>
            </div>
          </div>
        </div>
      </div>

      {/* Expiring Detail Modal */}
      <Dialog open={Boolean(expiringModal)} onOpenChange={(o) => !o && setExpiringModal(null)}>
        <DialogContent className="max-w-lg p-0 overflow-hidden">
          <DialogHeader className="border-b border-surface-border bg-surface-subtle/60 px-5 py-4">
            <DialogTitle className="font-display text-base font-bold">
              {expiringModal === 'subs' ? 'Abbonamenti in scadenza (7 gg)' : 'Certificati in scadenza (30 gg)'}
            </DialogTitle>
          </DialogHeader>
          <div className="border-b border-surface-border/70 bg-background-secondary/40 px-5 py-2.5">
            <Input
              placeholder="Filtra per nome..."
              value={modalSearch}
              onChange={(e) => setModalSearch(e.target.value)}
              className="!min-h-8 !h-8 !text-xs"
            />
          </div>
          <div className="max-h-96 divide-y divide-surface-border overflow-y-auto">
            {modalItems.length ? (
              modalItems.map((item) => {
                const dateLabel = formatDate(item.expiryDate);
                const todayMidnight = new Date();
                todayMidnight.setHours(0, 0, 0, 0);
                const expDate = item.expiryDate ? new Date(`${item.expiryDate}T00:00:00`) : null;
                const diffDays = expDate
                  ? Math.round((expDate.getTime() - todayMidnight.getTime()) / 86400000)
                  : null;
                const initials = item.userFullName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0] ?? '')
                  .join('')
                  .toUpperCase();
                const isSent = Boolean(remindedIds[item.userId]);
                const isBusy = remindingId === item.userId;

                return (
                  <div
                    key={`${item.userId}-${item.expiryDate}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-hover/50 transition-colors"
                  >
                    <Link
                      to={`/clients/${item.userId}`}
                      onClick={() => setExpiringModal(null)}
                      className="flex items-center gap-3 flex-1 min-w-0 group"
                    >
                      <span className="size-9 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold flex items-center justify-center shrink-0">
                        {initials || '?'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                          {item.userFullName}
                        </span>
                        <span className="flex items-center gap-2 mt-0.5 flex-wrap">
                          {diffDays !== null ? (
                            <Badge variant={diffDays <= 3 ? 'destructive' : 'warning'} className="!text-[10px]">
                              {diffDays <= 0 ? 'Scade oggi' : `Tra ${diffDays} gg`}
                            </Badge>
                          ) : (
                            <Badge variant={expiringModal === 'subs' ? 'warning' : 'destructive'} className="!text-[10px]">
                              {dateLabel}
                            </Badge>
                          )}
                          {item.subscriptionName && (
                            <span className="text-[11px] text-foreground-muted truncate">
                              {item.subscriptionName}
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleSendReminder(
                          item.userId,
                          dateLabel,
                          expiringModal === 'subs' ? 'sub' : 'cert',
                        )
                      }
                      className="btn-secondary !min-h-8 !px-2.5 !py-1 !text-xs shrink-0"
                      title="Invia Mail di Sollecito"
                    >
                      {isSent ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Mail className="w-3.5 h-3.5 text-primary" />
                      )}
                      <span className="hidden sm:inline">
                        {isBusy ? 'Invio...' : isSent ? 'Inviata' : 'Sollecita'}
                      </span>
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-foreground-muted">Nessun elemento trovato</div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
