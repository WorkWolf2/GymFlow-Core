import { useQuery } from '@tanstack/react-query';
import { Badge } from '@core/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { formatCurrency } from '@core/utils/format';
import { platformApi } from './api';

export function PlatformPlansPage() {
  const plansQuery = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Piani SaaS</h1>
        <p className="text-sm text-muted-foreground">Configurazione piani e feature entitlement</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {(plansQuery.data ?? []).map((p) => (
          <Card key={p.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{p.name}</CardTitle>
                <Badge variant="outline">{p.code}</Badge>
              </div>
              <CardDescription>
                {p.monthlyPrice != null ? `${formatCurrency(p.monthlyPrice)} / mese` : 'Prezzo custom'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {Object.entries(p.features ?? {}).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b pb-1 last:border-0">
                  <span className="font-mono">{k}</span>
                  <span>{String(v)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
