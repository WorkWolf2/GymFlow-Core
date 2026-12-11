import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@core/components/ui/card';
import { platformApi } from './api';

export function PlatformUsagePage() {
  const usageQuery = useQuery({
    queryKey: ['platform', 'usage'],
    queryFn: platformApi.getUsage,
  });

  const rows = usageQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Utilizzo Risorse</h1>
        <p className="text-sm text-muted-foreground">Metriche per tenant</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((row, idx) => (
          <Card key={String(row.gymId ?? idx)}>
            <CardHeader>
              <CardTitle className="text-base">{String(row.gymName ?? row.slug ?? `Tenant ${idx + 1}`)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              {Object.entries(row).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="text-muted-foreground">{k}</span>
                  <span className="font-medium">{String(v ?? '—')}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
