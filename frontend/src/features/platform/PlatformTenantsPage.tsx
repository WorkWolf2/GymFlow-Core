import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Download, PauseCircle, PlayCircle, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@core/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { formatDate, triggerBlobDownload } from '@core/utils/format';
import { platformApi } from './api';

export function PlatformTenantsPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const tenantsQuery = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: platformApi.listTenants,
  });

  const createMutation = useMutation({
    mutationFn: platformApi.createTenant,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Tenant creato');
      setCreateOpen(false);
      setName('');
      setSlug('');
      setAdminEmail('');
      setAdminPassword('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore creazione tenant'),
  });

  const suspendMutation = useMutation({
    mutationFn: (gymId: string) => platformApi.suspendTenant(gymId, 'Sospeso da console'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Tenant sospeso');
    },
  });

  const activateMutation = useMutation({
    mutationFn: (gymId: string) => platformApi.activateTenant(gymId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Tenant riattivato');
    },
  });

  const extendMutation = useMutation({
    mutationFn: (gymId: string) => platformApi.extendLicense(gymId, 30),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Licenza estesa di 30 giorni');
    },
  });

  const handleExport = async (gymId: string, gymSlug: string) => {
    try {
      const blob = await platformApi.exportTenant(gymId);
      triggerBlobDownload(blob, `tenant-${gymSlug}-export.json`);
    } catch {
      toast.error('Errore esportazione tenant');
    }
  };

  const tenants = tenantsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tenant Palestre</h1>
          <p className="text-sm text-muted-foreground">{tenants.length} tenant configurati</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Nuovo Tenant
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Elenco Tenant</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-4">Palestra</th>
                <th className="py-2 pr-4">Slug</th>
                <th className="py-2 pr-4">Stato</th>
                <th className="py-2 pr-4">Piano</th>
                <th className="py-2 pr-4">Scadenza Licenza</th>
                <th className="py-2 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tenants.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-4 font-medium">{t.name}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs">{t.slug}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={t.status === 'ACTIVE' ? 'success' : 'destructive'}>{t.status}</Badge>
                  </td>
                  <td className="py-2.5 pr-4">{t.planCode ?? 'BASE'}</td>
                  <td className="py-2.5 pr-4">{formatDate(t.licenseExpiresAt)}</td>
                  <td className="py-2.5 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" title="Estendi +30gg" onClick={() => extendMutation.mutate(t.id)}>
                        <CalendarPlus className="h-4 w-4" />
                      </Button>
                      {t.status === 'ACTIVE' ? (
                        <Button variant="ghost" size="icon" title="Sospendi" onClick={() => suspendMutation.mutate(t.id)}>
                          <PauseCircle className="h-4 w-4 text-amber-400" />
                        </Button>
                      ) : (
                        <Button variant="ghost" size="icon" title="Attiva" onClick={() => activateMutation.mutate(t.id)}>
                          <PlayCircle className="h-4 w-4 text-emerald-400" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" title="Esporta JSON" onClick={() => void handleExport(t.id, t.slug)}>
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuovo Tenant Palestra</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({ name, slug, adminEmail, adminPassword });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Nome Palestra *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Slug *</Label>
              <Input value={slug} onChange={(e) => setSlug(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Email Admin *</Label>
              <Input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Password Admin *</Label>
              <Input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                Crea Tenant
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
