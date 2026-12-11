import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  Calendar,
  Dumbbell,
  Edit2,
  Eye,
  EyeOff,
  FileText,
  Mail,
  MailCheck,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import {
  settingsApi,
  type SettingsTemplateItem,
  type SmtpSettingsData,
} from './api';

const SYSTEM_EXPIRATION_IDS = new Set([
  'subscription-expiration',
  'certificate-expiration',
  'client-welcome',
]);

function normalizeTemplateBody(body: string): string {
  const v = body.trim();
  return /< *[a-z][^>]*>/i.test(v) ? v : v.replace(/\n/g, '<br>');
}

function hasExpiryPlaceholder(body: string): boolean {
  return [
    '{expiryDate}',
    '{dataScadenza}',
    '{data_scadenza}',
    '{scadenza}',
  ].some((p) => body.includes(p));
}

function stripHtmlPreview(html?: string): string {
  if (!html) return '';
  return html.replace(/<br\s*\/?>/gi, ' ').replace(/<\/?[^>]+(>|$)/g, '');
}

function renderTemplateIcon(icon?: string) {
  switch (icon) {
    case 'user-plus':
      return <UserPlus className="w-4 h-4" />;
    case 'activity':
      return <Activity className="w-4 h-4" />;
    case 'sparkles':
      return <Sparkles className="w-4 h-4" />;
    case 'calendar':
      return <Calendar className="w-4 h-4" />;
    case 'bell':
      return <Bell className="w-4 h-4" />;
    case 'mail':
      return <Mail className="w-4 h-4" />;
    default:
      return <Dumbbell className="w-4 h-4" />;
  }
}

export function EmailSmtpSection() {
  const qc = useQueryClient();

  // SMTP form state
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpStarttls, setSmtpStarttls] = useState(true);
  const [showPwd, setShowPwd] = useState(false);

  // Send test email modal
  const [testEmailModalOpen, setTestEmailModalOpen] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');

  // Template modal state
  const [tmplModalOpen, setTmplModalOpen] = useState(false);
  const [tmplMode, setTmplMode] = useState<'standard' | 'expiration'>('standard');
  const [tmplId, setTmplId] = useState('');
  const [tmplName, setTmplName] = useState('');
  const [tmplCategory, setTmplCategory] = useState('Abbonamento');
  const [tmplColor, setTmplColor] = useState('text-accent');
  const [tmplIcon, setTmplIcon] = useState('dumbbell');
  const [tmplSubject, setTmplSubject] = useState('');
  const [tmplBody, setTmplBody] = useState('');

  // Delete template confirm
  const [deleteTarget, setDeleteTarget] = useState<SettingsTemplateItem | null>(
    null,
  );

  const smtpQuery = useQuery({
    queryKey: ['settings', 'smtp'],
    queryFn: settingsApi.getSmtp,
  });

  const emailTemplatesQuery = useQuery({
    queryKey: ['settings', 'email-templates'],
    queryFn: settingsApi.listEmailTemplates,
  });

  const expTemplatesQuery = useQuery({
    queryKey: ['settings', 'expiration-templates'],
    queryFn: settingsApi.listExpirationTemplates,
  });

  useEffect(() => {
    const d = smtpQuery.data;
    if (!d) return;
    setSmtpHost(d.smtpHost ?? '');
    setSmtpPort(String(d.smtpPort || 587));
    setSmtpUsername(d.smtpUsername ?? '');
    setSmtpPassword('');
    setSmtpStarttls(d.smtpStarttls !== false);
  }, [smtpQuery.data]);

  const hasSavedPassword = Boolean(smtpQuery.data?.hasPassword);
  const emailTemplates = emailTemplatesQuery.data ?? [];
  const expirationTemplates = expTemplatesQuery.data ?? [];

  const saveSmtpMutation = useMutation({
    mutationFn: settingsApi.saveSmtp,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'smtp'] });
      toast.success('Configurazione SMTP salvata!');
      setSmtpPassword('');
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Errore nel salvataggio SMTP',
      );
    },
  });

  const testSmtpMutation = useMutation({
    mutationFn: settingsApi.testSmtp,
    onSuccess: (res) => {
      toast.success(res?.message || 'SMTP connesso correttamente!');
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Impossibile connettersi al server SMTP.',
      );
    },
  });

  const sendTestEmailMutation = useMutation({
    mutationFn: settingsApi.sendTestEmail,
    onSuccess: (res) => {
      toast.success(res?.message || 'Email di prova inviata!');
      setTestEmailModalOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossibile inviare l'email di prova.",
      );
    },
  });

  const saveTemplatesMutation = useMutation({
    mutationFn: settingsApi.saveEmailTemplates,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings', 'email-templates'] });
      void qc.invalidateQueries({ queryKey: ['emails', 'templates'] });
      toast.success('Template email aggiornati');
      setTmplModalOpen(false);
      setDeleteTarget(null);
    },
    onError: () => toast.error('Errore salvataggio template email'),
  });

  const saveExpTemplatesMutation = useMutation({
    mutationFn: settingsApi.saveExpirationTemplates,
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ['settings', 'expiration-templates'],
      });
      toast.success('Template scadenze aggiornati');
      setTmplModalOpen(false);
    },
    onError: () => toast.error('Errore salvataggio template scadenze'),
  });

  function buildSmtpPayload(): SmtpSettingsData {
    return {
      smtpHost: smtpHost.trim(),
      smtpPort: Number.parseInt(smtpPort, 10) || 587,
      smtpUsername: smtpUsername.trim(),
      smtpPassword,
      smtpStarttls,
    };
  }

  function handleSaveSmtp(e: React.FormEvent) {
    e.preventDefault();
    saveSmtpMutation.mutate(buildSmtpPayload());
  }

  function handleTestSmtp() {
    const payload = buildSmtpPayload();
    if (!payload.smtpHost || !payload.smtpUsername) {
      toast.warning('Completa Host e Username per effettuare il test');
      return;
    }
    testSmtpMutation.mutate(payload);
  }

  function openNewTemplateModal() {
    setTmplMode('standard');
    setTmplId('');
    setTmplName('');
    setTmplCategory('Abbonamento');
    setTmplColor('text-accent');
    setTmplIcon('dumbbell');
    setTmplSubject('');
    setTmplBody('');
    setTmplModalOpen(true);
  }

  function openEditTemplateModal(
    tmpl: SettingsTemplateItem,
    mode: 'standard' | 'expiration',
  ) {
    setTmplMode(mode);
    setTmplId(tmpl.id);
    setTmplName(tmpl.name ?? '');
    setTmplCategory(tmpl.category ?? 'Altro');
    setTmplColor(tmpl.colorClass ?? 'text-accent');
    setTmplIcon(tmpl.icon ?? 'dumbbell');
    setTmplSubject(tmpl.subject ?? '');
    setTmplBody(tmpl.body ?? '');
    setTmplModalOpen(true);
  }

  function handleSaveTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (tmplMode === 'expiration') {
      const normalizedBody = normalizeTemplateBody(tmplBody);
      if (tmplId !== 'client-welcome' && !hasExpiryPlaceholder(normalizedBody)) {
        toast.warning('Il template deve contenere {expiryDate}');
        return;
      }
      const next = expirationTemplates.map((t) =>
        String(t.id) === String(tmplId)
          ? { ...t, subject: tmplSubject.trim(), body: normalizedBody }
          : t,
      );
      saveExpTemplatesMutation.mutate(next);
      return;
    }

    const tmplData: SettingsTemplateItem = {
      id: tmplId || `tmpl-${Date.now()}`,
      name: tmplName.trim(),
      category: tmplCategory,
      colorClass: tmplColor,
      icon: tmplIcon,
      subject: tmplSubject.trim(),
      body: normalizeTemplateBody(tmplBody),
    };
    const next = tmplId
      ? emailTemplates.map((t) =>
          String(t.id) === String(tmplId) ? tmplData : t,
        )
      : [...emailTemplates, tmplData];
    saveTemplatesMutation.mutate(next);
  }

  const isSystemTmpl = SYSTEM_EXPIRATION_IDS.has(tmplId);

  return (
    <div className="space-y-6">
      {/* SMTP Config */}
      <section className="card p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-surface-border pb-4">
          <div className="p-2.5 bg-violet-500/10 text-violet-400 rounded-xl shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Configurazione SMTP Email
            </h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Personalizza le credenziali SMTP per l&apos;invio delle email. Se non configurato, verrà utilizzato il server SMTP globale.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSmtp} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-foreground-muted mb-1">
                Host SMTP
              </label>
              <input
                type="text"
                required
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="input"
                placeholder="es. smtp.gmail.com"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground-muted mb-1">
                Porta SMTP
              </label>
              <input
                type="number"
                min={1}
                max={65535}
                required
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
                className="input"
                placeholder="es. 587"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-foreground-muted mb-1">
                Username (Email)
              </label>
              <input
                type="email"
                required
                value={smtpUsername}
                onChange={(e) => setSmtpUsername(e.target.value)}
                className="input"
                placeholder="es. palestra@gmail.com"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-foreground-muted">
                  Password / App Password
                </label>
                {hasSavedPassword && (
                  <span className="text-[11px] font-medium text-emerald-400">
                    ✓ Password salvata
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={smtpPassword}
                  onChange={(e) => setSmtpPassword(e.target.value)}
                  autoComplete="new-password"
                  className="input pr-10"
                  placeholder={
                    hasSavedPassword
                      ? '•••••••• (Password salvata)'
                      : 'Inserisci password o App Password'
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
                >
                  {showPwd ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-foreground-muted mt-1">
                {hasSavedPassword
                  ? 'Password salvata. Lascia vuoto per mantenerla invariata, oppure inserisci una nuova password.'
                  : 'Nessuna password salvata. Inserisci la password o App Password.'}
              </p>
            </div>
          </div>

          <label className="flex items-center cursor-pointer select-none">
            <input
              type="checkbox"
              checked={smtpStarttls}
              onChange={(e) => setSmtpStarttls(e.target.checked)}
              className="rounded border-surface-border text-primary"
            />
            <span className="ml-2 text-sm text-foreground">
              Abilita STARTTLS
            </span>
          </label>

          <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-surface-border">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testSmtpMutation.isPending}
                onClick={handleTestSmtp}
                className="btn-secondary text-xs"
              >
                <RefreshCw
                  className={`w-4 h-4 ${testSmtpMutation.isPending ? 'animate-spin' : ''}`}
                />
                {testSmtpMutation.isPending
                  ? 'Connessione...'
                  : 'Testa Connessione'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTestEmailTo(smtpUsername.trim());
                  setTestEmailModalOpen(true);
                }}
                className="btn-secondary text-xs text-primary hover:border-primary"
              >
                <Send className="w-4 h-4" />
                Invia Email di Prova
              </button>
            </div>

            <button
              type="submit"
              disabled={saveSmtpMutation.isPending}
              className="btn-primary"
            >
              <Save className="w-4 h-4" />
              {saveSmtpMutation.isPending ? 'Salvataggio...' : 'Salva SMTP'}
            </button>
          </div>
        </form>
      </section>

      {/* Custom Email Templates */}
      <section className="card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                Modelli Email Personalizzati
              </h2>
              <p className="text-xs text-foreground-muted mt-0.5">
                Crea e gestisci i template rapidi da usare per l&apos;invio ai tuoi iscritti.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openNewTemplateModal}
            className="btn-primary text-xs py-2 px-3.5 shrink-0 min-h-9"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuovo Template
          </button>
        </div>

        {emailTemplates.length === 0 ? (
          <div className="text-center py-8 text-foreground-muted text-sm bg-surface-hover/20 rounded-lg border border-dashed border-surface-border">
            Nessun template personalizzato presente. Verranno utilizzati i template predefiniti di sistema.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {emailTemplates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="card p-4 border-surface-border/50 flex flex-col justify-between hover:border-primary/40 transition-colors"
              >
                <div>
                  <div
                    className={`flex items-center gap-2 mb-2 ${tmpl.colorClass || 'text-primary'}`}
                  >
                    {renderTemplateIcon(tmpl.icon)}
                    <span className="text-[10px] font-bold">
                      {tmpl.category || 'Altro'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-foreground mb-1">
                    {tmpl.name || 'Senza nome'}
                  </h3>
                  <p className="text-xs text-foreground-muted font-medium truncate mb-2">
                    Oggetto: {tmpl.subject || ''}
                  </p>
                  <p className="text-xs text-foreground-muted line-clamp-2 leading-relaxed bg-surface-hover/30 p-2 rounded">
                    {stripHtmlPreview(tmpl.body)}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 mt-4 pt-2 border-t border-surface-border/40">
                  <button
                    type="button"
                    onClick={() => openEditTemplateModal(tmpl, 'standard')}
                    className="btn-secondary py-1 px-2.5 min-h-8 text-xs"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Modifica
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(tmpl)}
                    className="btn-ghost py-1 px-2.5 min-h-8 text-xs text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Elimina
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* System Automatic Templates */}
      <section className="card p-6 space-y-5">
        <div className="flex items-center gap-3 border-b border-surface-border pb-4">
          <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Modelli Email Automatiche di Sistema
            </h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Personalizza l&apos;email di benvenuto per i nuovi iscritti e gli avvisi automatici di scadenza.
            </p>
          </div>
        </div>

        {expirationTemplates.length === 0 ? (
          <div className="text-center py-8 text-foreground-muted text-sm bg-surface-hover/20 rounded-lg border border-dashed border-surface-border">
            Caricamento template automatici...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {expirationTemplates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="card p-4 border-surface-border/50 flex flex-col justify-between hover:border-primary/40 transition-colors"
              >
                <div>
                  <div
                    className={`flex items-center gap-2 mb-2 ${tmpl.colorClass || 'text-primary'}`}
                  >
                    {renderTemplateIcon(tmpl.icon)}
                    <span className="text-[10px] font-bold">
                      {tmpl.category || 'Sistema'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-foreground mb-1">
                    {tmpl.name || 'Senza nome'}
                  </h3>
                  <p className="text-xs text-foreground-muted font-medium truncate mb-2">
                    Oggetto: {tmpl.subject || ''}
                  </p>
                  <p className="text-xs text-foreground-muted line-clamp-2 leading-relaxed bg-surface-hover/30 p-2 rounded">
                    {stripHtmlPreview(tmpl.body)}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 mt-4 pt-2 border-t border-surface-border/40">
                  <button
                    type="button"
                    onClick={() => openEditTemplateModal(tmpl, 'expiration')}
                    className="btn-secondary py-1 px-2.5 min-h-8 text-xs"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Modifica
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Template Edit/Create Modal */}
      <Dialog open={tmplModalOpen} onOpenChange={setTmplModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {tmplMode === 'expiration'
                ? tmplId === 'client-welcome'
                  ? 'Modifica Email di Benvenuto'
                  : 'Modifica Template Scadenza'
                : tmplId
                  ? 'Modifica Template Email'
                  : 'Nuovo Template Email'}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveTemplate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1">
                Nome Template
              </label>
              <input
                type="text"
                required
                disabled={isSystemTmpl}
                value={tmplName}
                onChange={(e) => setTmplName(e.target.value)}
                className="input"
                placeholder="es. Sollecito Rinnovo"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1">
                  Categoria
                </label>
                <select
                  disabled={isSystemTmpl}
                  value={tmplCategory}
                  onChange={(e) => setTmplCategory(e.target.value)}
                  className="input"
                >
                  <option value="Abbonamento">Abbonamento</option>
                  <option value="Salute">Salute</option>
                  <option value="Iscrizione">Iscrizione</option>
                  <option value="Avviso">Avviso</option>
                  <option value="Altro">Altro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1">
                  Colore Tag
                </label>
                <select
                  disabled={isSystemTmpl}
                  value={tmplColor}
                  onChange={(e) => setTmplColor(e.target.value)}
                  className="input"
                >
                  <option value="text-accent">Azzurro (Accent)</option>
                  <option value="text-danger">Rosso (Danger)</option>
                  <option value="text-success">Verde (Success)</option>
                  <option value="text-warning">Giallo (Warning)</option>
                  <option value="text-foreground-muted">Grigio (Muted)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1">
                Icona Lucide
              </label>
              <select
                disabled={isSystemTmpl}
                value={tmplIcon}
                onChange={(e) => setTmplIcon(e.target.value)}
                className="input"
              >
                <option value="user-plus">User Plus (Benvenuto)</option>
                <option value="dumbbell">Dumbbell (Manubrio)</option>
                <option value="activity">Activity (Salute)</option>
                <option value="sparkles">Sparkles (Stelline)</option>
                <option value="calendar">Calendar (Calendario)</option>
                <option value="bell">Bell (Campanella)</option>
                <option value="mail">Mail (Posta)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1">
                Oggetto Email
              </label>
              <input
                type="text"
                required
                value={tmplSubject}
                onChange={(e) => setTmplSubject(e.target.value)}
                className="input"
                placeholder="Oggetto dell'email"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-foreground-muted">
                  Corpo Messaggio (HTML supportato)
                </label>
                <span className="text-[10px] text-primary font-medium">
                  {tmplId === 'client-welcome'
                    ? 'Placeholder: {name}, {clientCode}, {gymName}'
                    : isSystemTmpl
                      ? 'Placeholder: {name}, {gymName}, {expiryDate}'
                      : 'Usa {name}, {clientCode}, {gymName}, {expiryDate}'}
                </span>
              </div>
              <textarea
                rows={6}
                required
                value={tmplBody}
                onChange={(e) => setTmplBody(e.target.value)}
                className="input font-sans leading-relaxed text-sm"
                placeholder="Scrivi qui il messaggio..."
              />
            </div>

            <div className="pt-3 border-t border-surface-border flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setTmplModalOpen(false)}
                className="btn-ghost"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={
                  saveTemplatesMutation.isPending ||
                  saveExpTemplatesMutation.isPending
                }
                className="btn-primary"
              >
                <Save className="w-4 h-4" />
                Salva Template
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Send Test Email Modal */}
      <Dialog open={testEmailModalOpen} onOpenChange={setTestEmailModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Invia Email di Prova</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!testEmailTo.trim()) return;
              sendTestEmailMutation.mutate(testEmailTo.trim());
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-foreground-muted mb-1">
                Indirizzo email destinatario
              </label>
              <input
                type="email"
                required
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                className="input"
                placeholder="es. test@palestra.it"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTestEmailModalOpen(false)}
                className="btn-ghost"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={sendTestEmailMutation.isPending}
                className="btn-primary"
              >
                <Send className="w-4 h-4" />
                {sendTestEmailMutation.isPending ? 'Invio...' : 'Invia Prova'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Template */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Eliminare template?"
        description="Sei sicuro di voler eliminare questo template email?"
        confirmLabel="Sì, elimina"
        destructive
        loading={saveTemplatesMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          const next = emailTemplates.filter(
            (t) => String(t.id) !== String(deleteTarget.id),
          );
          saveTemplatesMutation.mutate(next);
        }}
      />
    </div>
  );
}
