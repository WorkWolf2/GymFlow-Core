import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CreditCard,
  FileWarning,
  ShieldCheck,
  ShieldX,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Badge } from '@core/components/ui/badge';
import { formatCurrency, formatDate, formatDateTime } from '@core/utils/format';
import { useDashboardData } from './hooks';

export function DashboardPage() {
  const {
    summary,
    analytics,
    expiringSubscriptions,
    expiringCertificates,
    unpaidSubscriptions,
    recentAccesses,
  } = useDashboardData();

  const s = summary.data;

  const kpis = [
    {
      label: 'Soci Attivi',
      value: s ? String(s.activeUsers) : '—',
      icon: Users,
    },
    {
      label: 'Accessi Oggi',
      value: s ? `${s.accessesToday} (${s.deniedToday} negati)` : '—',
      icon: Activity,
    },
    {
      label: 'Incassi Oggi',
      value: s ? formatCurrency(s.todayRevenue) : '—',
      sub: s && s.todayExpenses > 0 ? `Uscite: ${formatCurrency(s.todayExpenses)}` : undefined,
      icon: CreditCard,
    },
    {
      label: 'Da Incassare',
      value: s ? String(s.unpaidSubscriptions) : '—',
      sub: s ? `${s.expiringSubscriptions} abb. in scadenza · ${s.expiringCerts} cert.` : undefined,
      icon: AlertCircle,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Panoramica operativa e feed accessi in tempo reale</p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>{kpi.label}</CardDescription>
                <Icon className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{kpi.value}</div>
                {kpi.sub && <p className="mt-1 text-xs text-muted-foreground">{kpi.sub}</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Trend Chart + Live Access Feed */}
      <div className="grid gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Andamento Economico Mensile</CardTitle>
            <CardDescription>
              {analytics.data
                ? `Mese corrente: ${formatCurrency(analytics.data.economics.revenue)} · Profitto: ${formatCurrency(analytics.data.economics.profit)}`
                : 'Caricamento dati...'}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {analytics.data?.monthlyTrend?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.data.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.5rem',
                    }}
                  />
                  <Bar dataKey="revenue" name="Entrate" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Uscite" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Nessun dato economico disponibile
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Feed Accessi Live</CardTitle>
            <CardDescription>Ultimi passaggi registrati in tempo reale</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentAccesses.data?.content?.length ? (
              recentAccesses.data.content.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 border-b pb-2 last:border-0 last:pb-0">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    {item.granted ? (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <ShieldX className="h-4 w-4 shrink-0 text-destructive" />
                    )}
                    <div className="truncate">
                      {item.userId ? (
                        <Link to={`/clients/${item.userId}`} className="truncate text-sm font-medium hover:underline">
                          {item.userFullName}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-medium">{item.userFullName}</span>
                      )}
                      <div className="text-xs text-muted-foreground">{formatDateTime(item.accessTime)}</div>
                    </div>
                  </div>
                  <Badge variant={item.granted ? 'success' : 'destructive'}>
                    {item.granted ? 'Consentito' : item.denialReason ?? 'Negato'}
                  </Badge>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Nessun accesso recente</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Actionable Lists */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Abbonamenti in scadenza (7 gg)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {expiringSubscriptions.data?.length ? (
              expiringSubscriptions.data.slice(0, 6).map((item) => (
                <Link
                  key={`${item.userId}-${item.expiryDate}`}
                  to={`/clients/${item.userId}`}
                  className="flex items-center justify-between rounded-md p-2 text-sm hover:bg-muted/50"
                >
                  <div className="truncate">
                    <div className="font-medium">{item.userFullName}</div>
                    <div className="text-xs text-muted-foreground">{item.subscriptionName}</div>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-amber-400">
                    {formatDate(item.expiryDate)}
                    <ArrowUpRight className="h-3 w-3" />
                  </span>
                </Link>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Nessun abbonamento in scadenza</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileWarning className="h-4 w-4 text-amber-400" />
              Certificati in scadenza (30 gg)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {expiringCertificates.data?.length ? (
              expiringCertificates.data.slice(0, 6).map((item) => (
                <Link
                  key={`${item.userId}-${item.expiryDate}`}
                  to={`/clients/${item.userId}`}
                  className="flex items-center justify-between rounded-md p-2 text-sm hover:bg-muted/50"
                >
                  <span className="truncate font-medium">{item.userFullName}</span>
                  <span className="text-xs text-amber-400">{formatDate(item.expiryDate)}</span>
                </Link>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Nessun certificato in scadenza</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Abbonamenti non pagati</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {unpaidSubscriptions.data?.length ? (
              unpaidSubscriptions.data.slice(0, 6).map((item) => (
                <Link
                  key={item.subscriptionId}
                  to={`/clients/${item.userId}`}
                  className="flex items-center justify-between rounded-md p-2 text-sm hover:bg-muted/50"
                >
                  <div className="truncate">
                    <div className="font-medium">{item.userFullName}</div>
                    <div className="text-xs text-muted-foreground">{item.subscriptionName}</div>
                  </div>
                  <Badge variant="warning">{formatCurrency(item.price)}</Badge>
                </Link>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Tutti gli abbonamenti risultano saldati</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
