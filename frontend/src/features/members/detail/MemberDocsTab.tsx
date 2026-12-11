import { useState } from 'react';
import { ExternalLink, FolderOpen, Paperclip, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { formatDateTime } from '@core/utils/format';
import type { DossierDocument, Member } from '../types';
import { memberDetailApi } from './api';

interface MemberDocsTabProps {
  member: Member;
  documents: DossierDocument[];
  onManageDocs: () => void;
  onRefresh: () => void;
}

export function MemberDocsTab({
  member,
  documents,
  onManageDocs,
  onRefresh,
}: MemberDocsTabProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUploadDossierDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (name.trim()) fd.append('name', name.trim());
      if (description.trim()) fd.append('description', description.trim());
      await memberDetailApi.uploadDossierDocument(member.id, fd);
      toast.success('Documento caricato');
      setName('');
      setDescription('');
      setFile(null);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore caricamento documento');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDossierDoc = async (docId: string) => {
    try {
      await memberDetailApi.deleteDossierDocument(member.id, docId);
      toast.success('Documento eliminato');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione');
    }
  };

  return (
    <div className="space-y-5">
      {/* Documenti Identità */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Documenti Cliente</h2>
          </div>
          <button type="button" onClick={onManageDocs} className="text-xs font-semibold text-primary hover:underline">
            Carica
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
          {!member.docFrontPath && !member.docBackPath ? (
            <p className="text-center text-sm text-foreground-subtle md:col-span-2">Nessun documento caricato</p>
          ) : (
            <>
              {member.docFrontPath && (
                <a
                  href={member.docFrontPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-lg border border-surface-border bg-background-secondary/60 p-3 text-xs font-medium hover:bg-surface-hover"
                >
                  <span>Documento Fronte</span>
                  <ExternalLink className="h-3.5 w-3.5 text-primary" />
                </a>
              )}
              {member.docBackPath && (
                <a
                  href={member.docBackPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-lg border border-surface-border bg-background-secondary/60 p-3 text-xs font-medium hover:bg-surface-hover"
                >
                  <span>Documento Retro</span>
                  <ExternalLink className="h-3.5 w-3.5 text-primary" />
                </a>
              )}
            </>
          )}
        </div>
      </div>

      {/* Documenti Dossier */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-surface-border bg-surface-subtle/60 px-5 py-3.5">
          <Paperclip className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Documenti Dossier</h3>
        </div>

        <form onSubmit={(e) => void handleUploadDossierDoc(e)} className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome documento"
            className="input"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descrizione"
            className="input"
          />
          <input
            type="file"
            required
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="input"
          />
          <button type="submit" disabled={uploading || !file} className="btn-primary">
            {uploading ? 'Caricamento...' : 'Carica'}
          </button>
        </form>

        <div className="divide-y divide-surface-border">
          {documents.length ? (
            documents.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-foreground hover:text-primary hover:underline"
                  >
                    {doc.name}
                  </a>
                  <p className="text-xs text-foreground-muted">
                    {doc.description || '—'} · {formatDateTime(doc.uploadedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteDossierDoc(doc.id)}
                  className="rounded p-1.5 text-danger hover:bg-danger/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="p-5 text-center text-sm text-foreground-subtle">Nessun documento</p>
          )}
        </div>
      </div>
    </div>
  );
}
