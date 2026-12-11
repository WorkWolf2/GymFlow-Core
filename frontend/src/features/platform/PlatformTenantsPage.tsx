import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarPlus,
  Download,
  KeyRound,
  Layers,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@core/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { formatDate, triggerBlobDownload } from '@core/utils/format';
import { platformApi, type PlatformTenant } from './api';

export function PlatformTenantsPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [planCode, setPlanCode] = useState('BASE');

  const [extendTarget, setExtendTarget] = useState<PlatformTenant | null>(null);
  const [extendDays, setExtendDays] = useState('30');

  const [planTarget, setPlanTarget] = useState<PlatformTenant | null>(null);
  const [selectedPlanCode, setSelectedPlanCode] = useState('BASE');

  const [resetTarget, setResetTarget] = useState<PlatformTenant | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [purgeTarget, setPurgeTarget] = useState<PlatformTenant | null>(null);

  const tenantsQuery = useQuery({
    queryKey: ['platform', 'tenants'],
    queryFn: platformApi.listTenants,
  });

  const plansQuery = useQuery({
    queryKey: ['platform', 'plans'],
    queryFn: platformApi.listPlans,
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
      setPlanCode('BASE');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore creazione tenant'),
  });

  const suspendMutation = useMutation({
    mutationFn: (gymId: string) => platformApi.suspendTenant(gymId, 'Sospeso da console'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Tenant sospeso');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore sospensione'),
  });

  const activateMutation = useMutation({
    mutationFn: (gymId: string) => platformApi.activateTenant(gymId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Tenant riattivato');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore attivazione'),
  });

  const extendMutation = useMutation({
    mutationFn: ({ gymId, days }: { gymId: string; days: number }) =>
      platformApi.extendLicense(gymId, days),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Licenza estesa con successo');
      setExtendTarget(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore estensione licenza'),
  });

  const changePlanMutation = useMutation({
    mutationFn: ({ gymId, code }: { gymId: string; code: string }) =>
      platformApi.changePlan(gymId, code),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Piano aggiornato');
      setPlanTarget(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore cambio piano'),
  });

  const resetPwdMutation = useMutation({
    mutationFn: ({ gymId, pwd }: { gymId: string; pwd: string }) =>
      platformApi.resetAdminPassword(gymId, pwd),
    onSuccess: () => {
      toast.success('Password admin reimpostata');
      setResetTarget(null);
      setNewPassword('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore reset password'),
  });

  const purgeMutation = useMutation({
    mutationFn: (gymId: string) => platformApi.purgeTenant(gymId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform', 'tenants'] });
      toast.success('Tenant eliminato definitivamente');
      setPurgeTarget(null);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore eliminazione tenant'),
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
  const plans = plansQuery.data ?? [];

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
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Estendi licenza"
                        onClick={() => {
                          setExtendDays('30');
                          setExtendTarget(t);
                        }}
                      >
                        <CalendarPlus className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Cambia piano"
                        onClick={() => {
                          setSelectedPlanCode(t.planCode ?? plans[0]?.code ?? 'BASE');
                          setPlanTarget(t);
                        }}
                      >
                        <Layers className="h-4 w-4 text-primary" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Reset password admin"
                        onClick={() => {
                          setNewPassword('');
                          setResetTarget(t);
                        }}
                      >
                        <KeyRound className="h-4 w-4 text-sky-400" />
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
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Elimina tenant (Purge)"
                        onClick={() => setPurgeTarget(t)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Create Tenant Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuovo Tenant Palestra</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({ name, slug, adminEmail, adminPassword, planCode });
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
              <Label>Piano</Label>
              <select value={planCode} onChange={(e) => setPlanCode(e.target.value)} className="input">
                {plans.length > 0 ? (
                  plans.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.name} ({p.code})
                    </option>
                  ))
                ) : (
                  <option value="BASE">BASE</option>
                )}
              </select>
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

      {/* Extend License Modal */}
      <Dialog open={Boolean(extendTarget)} onOpenChange={(o) => !o && setExtendTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Estendi Licenza — {extendTarget?.name}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!extendTarget) return;
              extendMutation.mutate({
                gymId: extendTarget.id,
                days: Number.parseInt(extendDays, 10) || 30,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Giorni da aggiungere</Label>
              <Input
                type="number"
                min={1}
                max={3650}
                required
                value={extendDays}
                onChange={(e) => setExtendDays(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setExtendTarget(null)}>
                Annulla
              </Button>
              <Button type="submit" disabled={extendMutation.isPending}>
                Estendi
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Change Plan Modal */}
      <Dialog open={Boolean(planTarget)} onOpenChange={(o) => !o && setPlanTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cambia Piano — {planTarget?.name}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!planTarget) return;
              changePlanMutation.mutate({ gymId: planTarget.id, code: selectedPlanCode });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Seleziona Piano</Label>
              <select
                value={selectedPlanCode}
                onChange={(e) => setSelectedPlanCode(e.target.value)}
                className="input"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.name} ({p.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPlanTarget(null)}>
                Annulla
              </Button>
              <Button type="submit" disabled={changePlanMutation.isPending}>
                Aggiorna Piano
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Admin Password Modal */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset Password Admin — {resetTarget?.name}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!resetTarget || newPassword.length < 8) {
                toast.warning('Inserisci almeno 8 caratteri');
                return;
              }
              resetPwdMutation.mutate({ gymId: resetTarget.id, pwd: newPassword });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Nuova Password (min. 8 caratteri)</Label>
              <Input
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                Annulla
              </Button>
              <Button type="submit" disabled={resetPwdMutation.isPending}>
                Reimposta Password
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Purge Tenant Confirm */}
      <ConfirmDialog
        open={Boolean(purgeTarget)}
        onOpenChange={(o) => !o && setPurgeTarget(null)}
        title={`Eliminare definitivamente "${purgeTarget?.name ?? ''}"?`}
        description="Attenzione: verranno eliminati tutti i dati, clienti, abbonamenti e ricevute del tenant. Operazione irreversibile."
        confirmLabel="Sì, elimina definitivamente"
        destructive
        loading={purgeMutation.isPending}
        onConfirm={() => {
          if (purgeTarget) purgeMutation.mutate(purgeTarget.id);
        }}
      />
    </div>
  );
}
