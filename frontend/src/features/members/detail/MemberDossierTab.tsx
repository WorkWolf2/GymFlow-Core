import { useState } from 'react';
import {
  Activity,
  ClipboardList,
  Dumbbell,
  FileDown,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Trash2,
  UserCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { formatDate, formatDateTime, triggerBlobDownload } from '@core/utils/format';
import { membersApi } from '../api';
import type { ClientDossier, DossierProgress } from '../types';
import { memberDetailApi, type DossierProfileData } from './api';

interface MemberDossierTabProps {
  userId: string;
  dossier: ClientDossier | undefined;
  onAddMonitoring: () => void;
  onEditMonitoring: (item: DossierProgress) => void;
  onAddProgram: () => void;
  onRefresh: () => void;
}

export function MemberDossierTab({
  userId,
  dossier,
  onAddMonitoring,
  onEditMonitoring,
  onAddProgram,
  onRefresh,
}: MemberDossierTabProps) {
  const profile = (dossier?.profile ?? {}) as DossierProfileData;

  const [pdfFrom, setPdfFrom] = useState('');
  const [pdfTo, setPdfTo] = useState('');
  const [pdfMonth, setPdfMonth] = useState('');
  const [incAssessment, setIncAssessment] = useState(true);
  const [incProgress, setIncProgress] = useState(true);
  const [incPrograms, setIncPrograms] = useState(true);
  const [incNotes, setIncNotes] = useState(true);

  const [editingProfile, setEditingProfile] = useState(false);
  const [mainGoal, setMainGoal] = useState('');
  const [secondaryGoals, setSecondaryGoals] = useState('');
  const [expLevel, setExpLevel] = useState('');

  const [editingAssessment, setEditingAssessment] = useState(false);
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [measurements, setMeasurements] = useState('');
  const [assessmentText, setAssessmentText] = useState('');
  const [limitations, setLimitations] = useState('');
  const [biaFile, setBiaFile] = useState<File | null>(null);

  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const handleDownloadPdf = async () => {
    const q = new URLSearchParams();
    if (pdfFrom) q.set('from', pdfFrom);
    if (pdfTo) q.set('to', pdfTo);
    if (pdfMonth) q.set('month', pdfMonth);
    q.set('includeAssessment', String(incAssessment));
    q.set('includeProgress', String(incProgress));
    q.set('includePrograms', String(incPrograms));
    q.set('includeNotes', String(incNotes));
    try {
      const blob = await memberDetailApi.downloadDossierPdfWithParams(userId, q.toString());
      triggerBlobDownload(blob, `dossier-${userId}.pdf`);
    } catch {
      toast.error('Errore generazione PDF Dossier');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('mainGoal', mainGoal);
      fd.append('secondaryGoals', secondaryGoals);
      fd.append('experienceLevel', expLevel);
      await memberDetailApi.saveProfile(userId, fd);
      toast.success('Profilo aggiornato');
      setEditingProfile(false);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio profilo');
    }
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      if (weight) fd.append('initialWeight', weight);
      if (height) fd.append('initialHeight', height);
      fd.append('initialMeasurements', measurements);
      fd.append('initialAssessment', assessmentText);
      fd.append('limitations', limitations);
      if (biaFile) fd.append('biaFile', biaFile);
      await memberDetailApi.saveProfile(userId, fd);
      toast.success('Valutazione iniziale salvata');
      setEditingAssessment(false);
      setBiaFile(null);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio valutazione');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setSavingNote(true);
    try {
      await membersApi.addDossierNote(userId, noteContent.trim());
      setNoteContent('');
      toast.success('Nota salvata');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio nota');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Dossier header with print controls */}
      <div className="card space-y-3 p-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-bold text-foreground">Dossier Monitoraggio</h2>
            <p className="text-xs text-foreground-muted">Percorso, valutazione, schede e note del cliente</p>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            className="btn-primary !min-h-8 !px-3 !py-1.5 !text-xs flex shrink-0 items-center gap-1.5 self-start sm:self-auto"
          >
            <FileDown className="h-3.5 w-3.5" />
            Scarica PDF Dossier
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3 border-t border-surface-border/70 pt-2">
          <div>
            <label className="mb-1 block text-[10px] font-medium text-foreground-muted">Periodo</label>
            <div className="flex items-center gap-1.5">
              <input type="date" value={pdfFrom} onChange={(e) => setPdfFrom(e.target.value)} className="input h-8 w-32 px-2 text-xs" />
              <span className="text-xs text-foreground-muted">→</span>
              <input type="date" value={pdfTo} onChange={(e) => setPdfTo(e.target.value)} className="input h-8 w-32 px-2 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium text-foreground-muted">Oppure mese</label>
            <input type="month" value={pdfMonth} onChange={(e) => setPdfMonth(e.target.value)} className="input h-8 w-36 px-2 text-xs" />
          </div>
          <div className="flex flex-wrap gap-2.5 pb-1 text-xs">
            <label className="flex cursor-pointer items-center gap-1 text-foreground-muted">
              <input type="checkbox" checked={incAssessment} onChange={(e) => setIncAssessment(e.target.checked)} /> Valutazione
            </label>
            <label className="flex cursor-pointer items-center gap-1 text-foreground-muted">
              <input type="checkbox" checked={incProgress} onChange={(e) => setIncProgress(e.target.checked)} /> Monitoraggio
            </label>
            <label className="flex cursor-pointer items-center gap-1 text-foreground-muted">
              <input type="checkbox" checked={incPrograms} onChange={(e) => setIncPrograms(e.target.checked)} /> Programmazione
            </label>
            <label className="flex cursor-pointer items-center gap-1 text-foreground-muted">
              <input type="checkbox" checked={incNotes} onChange={(e) => setIncNotes(e.target.checked)} /> Note
            </label>
          </div>
        </div>
      </div>

      {/* 1. Anagrafica & Obiettivi */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/60 px-5 py-3">
          <div className="flex items-center gap-2">
            <UserCircle className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Anagrafica &amp; Obiettivi</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setMainGoal(profile.mainGoal ?? '');
              setSecondaryGoals(profile.secondaryGoals ?? '');
              setExpLevel(profile.experienceLevel ?? '');
              setEditingProfile((v) => !v);
            }}
            className="btn-ghost !min-h-8 !px-2.5 !py-1 flex items-center gap-1.5 text-xs text-primary"
          >
            <Pencil className="h-3.5 w-3.5" />
            Modifica
          </button>
        </div>

        {!editingProfile ? (
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Data Prima Iscrizione</p>
              <p className="text-sm font-medium text-foreground">
                {profile.firstRegistrationDate ? formatDate(profile.firstRegistrationDate) : '—'}
              </p>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Obiettivo Principale</p>
              <p className="text-sm text-foreground">{profile.mainGoal || '—'}</p>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Obiettivi Secondari</p>
              <p className="text-sm text-foreground">{profile.secondaryGoals || '—'}</p>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Livello Esperienza</p>
              <p className="text-sm text-foreground">{profile.experienceLevel || '—'}</p>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Obiettivo Principale</label>
                <textarea rows={3} value={mainGoal} onChange={(e) => setMainGoal(e.target.value)} className="input resize-none" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Obiettivi Secondari</label>
                <textarea rows={3} value={secondaryGoals} onChange={(e) => setSecondaryGoals(e.target.value)} className="input resize-none" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Livello Esperienza</label>
                <select value={expLevel} onChange={(e) => setExpLevel(e.target.value)} className="input">
                  <option value="">— Seleziona —</option>
                  <option value="BASSO">Basso</option>
                  <option value="MEDIO">Medio</option>
                  <option value="ALTO">Alto</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setEditingProfile(false)} className="btn-ghost text-sm">
                Annulla
              </button>
              <button type="submit" className="btn-primary flex items-center gap-1.5 text-sm">
                <Save className="h-4 w-4" />
                Salva
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. Valutazione Iniziale */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/60 px-5 py-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Valutazione Iniziale</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setWeight(profile.initialWeight != null ? String(profile.initialWeight) : '');
              setHeight(profile.initialHeight != null ? String(profile.initialHeight) : '');
              setMeasurements(profile.initialMeasurements ?? '');
              setAssessmentText(profile.initialAssessment ?? '');
              setLimitations(profile.limitations ?? '');
              setEditingAssessment((v) => !v);
            }}
            className="btn-ghost !min-h-8 !px-2.5 !py-1 flex items-center gap-1.5 text-xs text-primary"
          >
            <Pencil className="h-3.5 w-3.5" />
            Modifica
          </button>
        </div>

        {!editingAssessment ? (
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-lg border border-surface-border bg-background-secondary/70 p-3 text-center">
                <p className="mb-1 text-[10px] text-foreground-subtle">Peso Iniziale</p>
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {profile.initialWeight != null ? `${profile.initialWeight} kg` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-surface-border bg-background-secondary/70 p-3 text-center">
                <p className="mb-1 text-[10px] text-foreground-subtle">Altezza</p>
                <p className="text-sm font-bold tabular-nums text-foreground">
                  {profile.initialHeight != null ? `${profile.initialHeight} cm` : '—'}
                </p>
              </div>
              <div className="col-span-2 rounded-lg border border-surface-border bg-background-secondary/70 p-3 text-center sm:col-span-1 lg:col-span-3">
                <p className="mb-1 text-[10px] text-foreground-subtle">File BIA Iniziale</p>
                {profile.initialBiaUrl ? (
                  <a href={profile.initialBiaUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-primary hover:underline">
                    Visualizza BIA
                  </a>
                ) : (
                  <span className="text-sm italic text-foreground-subtle">Nessun file</span>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Circonferenze Iniziali</p>
                <p className="whitespace-pre-line text-sm text-foreground">{profile.initialMeasurements || '—'}</p>
              </div>
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Valutazione Scritta</p>
                <p className="whitespace-pre-line text-sm text-foreground">{profile.initialAssessment || '—'}</p>
              </div>
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground-subtle">Limitazioni Segnalate</p>
                <p className="whitespace-pre-line text-sm text-foreground">{profile.limitations || '—'}</p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSaveAssessment(e)} className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Peso (kg)</label>
                <input type="number" step="0.01" min="0" value={weight} onChange={(e) => setWeight(e.target.value)} className="input" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Altezza (cm)</label>
                <input type="number" step="0.1" min="0" value={height} onChange={(e) => setHeight(e.target.value)} className="input" />
              </div>
              <div className="col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">File BIA (PDF o immagine)</label>
                <input type="file" accept=".pdf,image/*,.xlsx,.xls" onChange={(e) => setBiaFile(e.target.files?.[0] ?? null)} className="input" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Circonferenze Iniziali</label>
                <textarea rows={4} value={measurements} onChange={(e) => setMeasurements(e.target.value)} className="input resize-none" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Valutazione Scritta</label>
                <textarea rows={4} value={assessmentText} onChange={(e) => setAssessmentText(e.target.value)} className="input resize-none" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Limitazioni Segnalate</label>
                <textarea rows={4} value={limitations} onChange={(e) => setLimitations(e.target.value)} className="input resize-none" />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button type="button" onClick={() => setEditingAssessment(false)} className="btn-ghost text-sm">
                Annulla
              </button>
              <button type="submit" className="btn-primary flex items-center gap-1.5 text-sm">
                <Save className="h-4 w-4" />
                Salva Valutazione
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 3. Monitoraggio Periodico */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/60 px-5 py-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Monitoraggio Periodico</h3>
            <span className="text-[10px] text-foreground-subtle">{dossier?.progress?.length ?? 0}</span>
          </div>
          <button type="button" onClick={onAddMonitoring} className="btn-primary flex h-8 items-center gap-1.5 px-3 text-xs">
            <Plus className="h-3.5 w-3.5" />
            Nuovo Controllo
          </button>
        </div>
        <div className="divide-y divide-surface-border">
          {dossier?.progress?.length ? (
            dossier.progress.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                <div>
                  <div className="font-semibold text-foreground">
                    {formatDate(p.recordedDate)}
                    {p.weight != null ? ` · ${p.weight} kg` : ''}
                    {p.bodyFatPercentage != null ? ` · ${p.bodyFatPercentage}% BF` : ''}
                    {p.muscleMass != null ? ` · ${p.muscleMass} kg musc.` : ''}
                  </div>
                  {p.progressNotes && <p className="text-xs text-foreground-muted">{p.progressNotes}</p>}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onEditMonitoring(p)}
                    className="rounded p-1.5 text-foreground-muted hover:bg-surface-active hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void memberDetailApi.deleteProgress(userId, p.id).then(onRefresh)}
                    className="rounded p-1.5 text-danger hover:bg-danger/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="p-6 text-center text-sm text-foreground-subtle">Nessun controllo registrato</p>
          )}
        </div>
      </div>

      {/* 4. Programmazione Allenamento */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/60 px-5 py-3">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Programmazione Allenamento</h3>
          </div>
          <button type="button" onClick={onAddProgram} className="btn-primary flex h-8 items-center gap-1.5 px-3 text-xs">
            <Plus className="h-3.5 w-3.5" />
            Aggiungi Scheda
          </button>
        </div>
        <div className="divide-y divide-surface-border">
          {dossier?.programs?.length ? (
            dossier.programs.map((pr) => (
              <div key={pr.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                <div>
                  <div className="font-medium text-foreground">
                    {pr.startDate ? formatDate(pr.startDate) : 'Scheda'}
                    {pr.coachName ? ` · Coach: ${pr.coachName}` : ''}
                  </div>
                  {pr.changesMade && <p className="text-xs text-foreground-muted">{pr.changesMade}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {pr.programFileUrl && (
                    <a href={pr.programFileUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-primary hover:underline">
                      Apri File
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void memberDetailApi.deleteProgram(userId, pr.id).then(onRefresh)}
                    className="rounded p-1.5 text-danger hover:bg-danger/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="p-6 text-center text-sm text-foreground-subtle">Nessuna scheda caricata</p>
          )}
        </div>
      </div>

      {/* 5. Note del Percorso */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-surface-border bg-surface-subtle/60 px-5 py-3">
          <MessageSquare className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Note del Percorso</h3>
        </div>
        <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-3 p-5">
          <textarea
            rows={2}
            required
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Aggiungi una nota narrativa al percorso..."
            className="input flex-1 resize-none"
          />
          <button type="submit" disabled={savingNote} className="btn-primary shrink-0 self-end">
            Salva
          </button>
        </form>
        <div className="divide-y divide-surface-border">
          {dossier?.notes?.length ? (
            dossier.notes.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-3 px-5 py-3.5 text-sm">
                <div>
                  <p className="whitespace-pre-line text-foreground">{n.content}</p>
                  <p className="mt-1 text-xs text-foreground-muted">
                    {n.authorName ?? 'Staff'} · {formatDateTime(n.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void membersApi.deleteDossierNote(userId, n.id).then(onRefresh)}
                  className="rounded p-1.5 text-danger hover:bg-danger/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="p-5 text-center text-sm text-foreground-subtle">Nessuna nota</p>
          )}
        </div>
      </div>
    </section>
  );
}
