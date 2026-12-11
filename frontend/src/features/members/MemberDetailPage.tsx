import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileText, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { formatDate, formatDateTime, triggerBlobDownload } from '@core/utils/format';
import { membersApi } from './api';
import { useMember, useMemberDossier, useMemberMutations } from './hooks';

export function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: member, isLoading } = useMember(id);
  const { data: dossier } = useMemberDossier(id);
  const { invalidate } = useMemberMutations();

  const [tab, setTab] = useState<'overview' | 'dossier'>('overview');
  const [certExpiry, setCertExpiry] = useState('');
  const [certFile, setCertFile] = useState<File | undefined>();
  const [uploadingCert, setUploadingCert] = useState(false);

  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  if (isLoading) {
    return <div className="h-40 animate-pulse rounded-xl bg-muted" />;
  }

  if (!member) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">Cliente non trovato.</p>
        <Button asChild variant="outline">
          <Link to="/clients">Torna alla lista</Link>
        </Button>
      </div>
    );
  }

  const handleCertUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certExpiry) return;
    setUploadingCert(true);
    try {
      await membersApi.uploadCertificate(member.id, { expiryDate: certExpiry, file: certFile });
      toast.success('Certificato medico aggiornato');
      setCertExpiry('');
      setCertFile(undefined);
      invalidate(member.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore caricamento certificato');
    } finally {
      setUploadingCert(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setSavingNote(true);
    try {
      await membersApi.addDossierNote(member.id, noteContent.trim());
      setNoteContent('');
      toast.success('Nota aggiunta');
      invalidate(member.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio nota');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await membersApi.deleteDossierNote(member.id, noteId);
      toast.success('Nota rimossa');
      invalidate(member.id);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione nota');
    }
  };

  const handleDownload = async (type: 'sheet' | 'gdpr' | 'dossier') => {
    try {
      if (type === 'sheet') {
        const blob = await membersApi.downloadSheetPdf(member.id);
        triggerBlobDownload(blob, `scheda-${member.clientCode ?? member.id}.pdf`);
      } else if (type === 'gdpr') {
        const blob = await membersApi.downloadGdprExport(member.id);
        triggerBlobDownload(blob, `gdpr-export-${member.id}.json`);
      } else {
        const blob = await membersApi.downloadDossierPdf(member.id);
        triggerBlobDownload(blob, `dossier-${member.clientCode ?? member.id}.pdf`);
      }
    } catch {
      toast.error('Errore durante il download');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/clients">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{member.fullName}</h1>
              <Badge variant={member.hasActiveSubscription ? 'success' : 'secondary'}>
                {member.hasActiveSubscription ? 'Abbonamento Attivo' : 'Non Attivo'}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Codice #{member.clientCode ?? '—'} · {member.email ?? 'Nessuna email'} · {member.phone ?? 'Nessun telefono'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleDownload('sheet')}>
            <FileText className="h-4 w-4" />
            Scheda PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleDownload('dossier')}>
            <Download className="h-4 w-4" />
            Dossier PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleDownload('gdpr')}>
            <Download className="h-4 w-4" />
            Export GDPR
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b pb-2">
        <Button
          variant={tab === 'overview' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setTab('overview')}
        >
          Anagrafica &amp; Certificato
        </Button>
        <Button
          variant={tab === 'dossier' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setTab('dossier')}
        >
          Dossier Tecnico
        </Button>
      </div>

      {tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Dati Anagrafici</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">Codice Fiscale</div>
                <div className="font-medium">{member.fiscalCode ?? '—'}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Data di Nascita</div>
                <div className="font-medium">{formatDate(member.birthDate)}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Luogo di Nascita</div>
                <div className="font-medium">
                  {member.birthPlace ? `${member.birthPlace} (${member.birthProvince ?? ''})` : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Tag NFC</div>
                <div className="font-mono text-xs">{member.nfcTagUid ?? 'Non associato'}</div>
              </div>
              <div className="col-span-2">
                <div className="text-xs text-muted-foreground">Indirizzo</div>
                <div className="font-medium">{member.address ?? '—'}</div>
              </div>
              <div className="col-span-2">
                <div className="text-xs text-muted-foreground">Note</div>
                <div>{member.notes ?? '—'}</div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Certificato Medico</CardTitle>
              <CardDescription>
                Stato attuale: <strong>{member.certStatus}</strong> · Scadenza:{' '}
                {formatDate(member.certExpiryDate)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PermissionGuard permission="USER_WRITE">
                <form onSubmit={(e) => void handleCertUpload(e)} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="certExpiry">Nuova data scadenza *</Label>
                    <Input
                      id="certExpiry"
                      type="date"
                      value={certExpiry}
                      onChange={(e) => setCertExpiry(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="certFile">Allegato (PDF/Immagine)</Label>
                    <Input
                      id="certFile"
                      type="file"
                      onChange={(e) => setCertFile(e.target.files?.[0])}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={uploadingCert || !certExpiry}>
                    <Upload className="h-4 w-4" />
                    {uploadingCert ? 'Caricamento...' : 'Aggiorna Certificato'}
                  </Button>
                </form>
              </PermissionGuard>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Note Dossier</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <PermissionGuard permission="USER_WRITE">
                <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-2">
                  <Input
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Aggiungi una nota tecnica..."
                  />
                  <Button type="submit" size="sm" disabled={savingNote || !noteContent.trim()}>
                    <Plus className="h-4 w-4" />
                    Aggiungi
                  </Button>
                </form>
              </PermissionGuard>

              <div className="space-y-2">
                {dossier?.notes?.length ? (
                  dossier.notes.map((n) => (
                    <div key={n.id} className="flex items-start justify-between rounded-lg border p-3 text-sm">
                      <div>
                        <p>{n.content}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {n.authorName ?? 'Staff'} · {formatDateTime(n.createdAt)}
                        </p>
                      </div>
                      <PermissionGuard permission="USER_WRITE">
                        <Button variant="ghost" size="icon" onClick={() => void handleDeleteNote(n.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </PermissionGuard>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">Nessuna nota nel dossier</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Progressi &amp; Schede</CardTitle>
              <CardDescription>
                {dossier?.progress?.length ?? 0} rilevazioni · {dossier?.programs?.length ?? 0} schede ·{' '}
                {dossier?.documents?.length ?? 0} documenti
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {dossier?.progress?.length ? (
                dossier.progress.slice(0, 5).map((p) => (
                  <div key={p.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex justify-between font-medium">
                      <span>{formatDate(p.recordedDate)}</span>
                      <span>
                        {p.weight ? `${p.weight} kg` : ''} {p.bodyFatPercentage ? `· ${p.bodyFatPercentage}% BF` : ''}
                      </span>
                    </div>
                    {p.observations && <p className="mt-1 text-xs text-muted-foreground">{p.observations}</p>}
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Nessuna rilevazione progressi registrata</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
