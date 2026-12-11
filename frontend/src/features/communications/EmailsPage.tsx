import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  AtSign,
  Bold,
  Calendar,
  Check,
  Code2,
  CornerDownLeft,
  Dumbbell,
  Eye,
  FileSearch,
  Italic,
  LayoutTemplate,
  Link as LinkIcon,
  Mail,
  PenLine,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { useRealtime } from '@core/ws/useRealtime';
import type { RealtimeEvent } from '@core/ws/StompClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import {
  communicationsApi,
  type EmailClientItem,
  type EmailTemplateItem,
} from './api';

const DEFAULT_TEMPLATES: EmailTemplateItem[] = [
  {
    id: 'default-1',
    name: 'Scadenza Abbonamento',
    category: 'Abbonamento',
    icon: 'dumbbell',
    colorClass: 'text-primary',
    subject: 'Avviso abbonamento in scadenza - GymFlow',
    body: "Ciao {name},<br><br>Ti ricordiamo che il tuo abbonamento presso la nostra struttura <strong>GymFlow</strong> è in scadenza.<br><br>Ti invitiamo a passare in reception al più presto per effettuare il rinnovo ed evitare l'interruzione dei servizi.<br><br>Un cordiale saluto,<br>Lo staff di GymFlow",
  },
  {
    id: 'default-2',
    name: 'Rinnovo Certificato Medico',
    category: 'Salute',
    icon: 'activity',
    colorClass: 'text-red-400',
    subject: 'Scadenza Certificato Medico obbligatorio - GymFlow',
    body: "Ciao {name},<br><br>Ti ricordiamo che il tuo <strong>certificato medico di idoneità all'attività sportiva</strong> è scaduto o scadrà a breve.<br><br>Ti preghiamo di consegnare la copia aggiornata alla reception.<br><br>A presto,<br>La Direzione di GymFlow",
  },
  {
    id: 'default-3',
    name: 'Benvenuto Nuovo Iscritto',
    category: 'Iscrizione',
    icon: 'sparkles',
    colorClass: 'text-emerald-400',
    subject: 'Benvenuto in GymFlow! Iniziamo insieme',
    body: "Ciao {name},<br><br>Siamo davvero entusiasti di darti il benvenuto nella nostra famiglia!<br><br>La tua iscrizione è ora attiva. Il nostro staff è a tua completa disposizione.<br><br>Ci vediamo in palestra!<br><br>Il Team di GymFlow",
  },
  {
    id: 'default-4',
    name: 'Chiusure Festività',
    category: 'Avviso',
    icon: 'calendar',
    colorClass: 'text-amber-400',
    subject: 'Avviso di Chiusura Straordinaria / Festività',
    body: 'Gentile cliente,<br><br>Ti comunichiamo che in occasione delle prossime festività, la nostra struttura subirà delle variazioni di orario:<br><br><strong>Giorno Festivo</strong>: CHIUSO<br><br>Auguriamo a te e alla tua famiglia buone feste!<br><br>Lo Staff',
  },
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEmailBody(body: string): string {
  return /<\s*[a-z][^>]*>/i.test(body) ? body : body.replace(/\n/g, '<br>');
}

function getInitials(firstName?: string | null, lastName?: string | null): string {
  const f = (firstName ?? '').trim().charAt(0);
  const l = (lastName ?? '').trim().charAt(0);
  return (l + f || '?').toUpperCase();
}

function renderTemplateIcon(icon?: string) {
  switch (icon) {
    case 'activity':
      return <Activity className="w-3.5 h-3.5" />;
    case 'sparkles':
      return <Sparkles className="w-3.5 h-3.5" />;
    case 'calendar':
      return <Calendar className="w-3.5 h-3.5" />;
    default:
      return <Dumbbell className="w-3.5 h-3.5" />;
  }
}

export function EmailsPage() {
  const [searchParams] = useSearchParams();
  const preselectedUserId = searchParams.get('userId');

  const [clientSearch, setClientSearch] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<EmailClientItem | null>(null);
  const [manualEmail, setManualEmail] = useState('');

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [editorTab, setEditorTab] = useState<'write' | 'preview'>('write');

  const [templateSearch, setTemplateSearch] = useState('');
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  const clientSearchRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preselectedAppliedRef = useRef(false);

  useRealtime('/topic/realtime', (ev: RealtimeEvent) => {
    if (ev.entity?.toUpperCase() === 'EMAIL' && ev.action?.toUpperCase() === 'BULK_SENT') {
      const payload = (ev.payload ?? {}) as { sent?: number; failed?: number };
      const sent = payload.sent ?? 0;
      const failed = payload.failed ?? 0;
      if (failed === 0) {
        toast.success(`Invio massivo completato: ${sent} email inviate.`);
      } else if (sent > 0) {
        toast.warning(`Invio massivo completato: ${sent} inviate, ${failed} fallite.`);
      } else {
        toast.error(`Invio massivo fallito: ${failed} errori.`);
      }
    }
  });

  const clientsQuery = useQuery({
    queryKey: ['emails', 'clients'],
    queryFn: communicationsApi.listClients,
  });

  const templatesQuery = useQuery({
    queryKey: ['emails', 'templates'],
    queryFn: communicationsApi.listTemplates,
  });

  const allClients = useMemo(
    () => clientsQuery.data?.content ?? [],
    [clientsQuery.data],
  );

  const validEmailClientsCount = useMemo(
    () => allClients.filter((u) => Boolean(u.email && u.email.trim() !== '')).length,
    [allClients],
  );

  // Preselect from ?userId=... once clients load
  useEffect(() => {
    if (
      preselectedUserId &&
      preselectedUserId !== 'undefined' &&
      preselectedUserId !== 'null' &&
      !preselectedAppliedRef.current &&
      allClients.length > 0
    ) {
      const match = allClients.find((u) => String(u.id) === String(preselectedUserId));
      if (match) {
        preselectedAppliedRef.current = true;
        const code = match.clientCode ? `#${match.clientCode} · ` : '';
        const fullName = `${match.lastName ?? ''} ${match.firstName ?? ''}`.trim();
        setSelectedClient(match);
        setClientSearch(`${code}${fullName}`);
        setManualEmail('');
      }
    }
  }, [preselectedUserId, allClients]);

  // Close client dropdown on outside click / Escape
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        clientSearchRef.current &&
        !clientSearchRef.current.contains(e.target as Node)
      ) {
        setClientDropdownOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setClientDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return allClients.slice(0, 15);
    return allClients
      .filter((u) => {
        const full = `${u.lastName ?? ''} ${u.firstName ?? ''} ${u.fullName ?? ''}`.toLowerCase();
        const code = u.clientCode ? String(u.clientCode).toLowerCase() : '';
        const mail = (u.email ?? '').toLowerCase();
        const cf = (u.fiscalCode ?? '').toLowerCase();
        return full.includes(q) || code.includes(q) || mail.includes(q) || cf.includes(q);
      })
      .slice(0, 15);
  }, [allClients, clientSearch]);

  const allTemplates = useMemo(() => {
    const raw = templatesQuery.data ?? [];
    return raw.length > 0 ? raw : DEFAULT_TEMPLATES;
  }, [templatesQuery.data]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return allTemplates;
    return allTemplates.filter(
      (t) =>
        (t.name ?? '').toLowerCase().includes(q) ||
        (t.category ?? '').toLowerCase().includes(q) ||
        (t.subject ?? '').toLowerCase().includes(q),
    );
  }, [allTemplates, templateSearch]);

  function resetComposer() {
    setSelectedClient(null);
    setClientSearch('');
    setManualEmail('');
    setSubject('');
    setBody('');
    setActiveTemplateId(null);
    setClientDropdownOpen(false);
  }

  const sendSingleMutation = useMutation({
    mutationFn: communicationsApi.sendEmail,
    onSuccess: () => {
      toast.success('Email inviata con successo!');
      resetComposer();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof ApiError ? err.message : "Impossibile completare l'invio";
      toast.error(`Errore: ${msg}`);
    },
  });

  const sendAllMutation = useMutation({
    mutationFn: communicationsApi.sendAll,
    onSuccess: (res) => {
      setBulkModalOpen(false);
      if (res?.status === 'QUEUED') {
        toast.info(
          `Invio massivo avviato in background per ${res.queued ?? 0} destinatari`,
        );
        resetComposer();
      } else if ((res?.totalFailed ?? 0) === 0) {
        toast.success(
          `Email massiva inviata con successo a ${res?.totalSent ?? 0} clienti!`,
        );
        resetComposer();
      } else if ((res?.totalSent ?? 0) > 0) {
        toast.warning(
          `Invio parziale: inviate ${res?.totalSent ?? 0} email, ma ${res?.totalFailed ?? 0} invii sono falliti.`,
        );
      } else {
        toast.error(
          `Errore nell'invio massivo. Tutti i ${res?.totalFailed ?? 0} tentativi sono falliti.`,
        );
      }
    },
    onError: (err: unknown) => {
      setBulkModalOpen(false);
      if (err instanceof ApiError && err.status === 409) {
        toast.warning(
          err.message || 'Un invio massivo è già in corso. Attendi il completamento.',
        );
        return;
      }
      toast.error(
        err instanceof ApiError
          ? `Errore di massa: ${err.message}`
          : "Errore nell'invio di massa",
      );
    },
  });

  function handleSelectClient(u: EmailClientItem) {
    const code = u.clientCode ? `#${u.clientCode} · ` : '';
    const fullName = `${u.lastName ?? ''} ${u.firstName ?? ''}`.trim();
    setSelectedClient(u);
    setClientSearch(`${code}${fullName}`);
    setManualEmail('');
    setClientDropdownOpen(false);
  }

  function handleClearClient() {
    setSelectedClient(null);
    setClientSearch('');
    setClientDropdownOpen(false);
  }

  function insertAtCursor(openTag: string, closeTag = '') {
    const textarea = textareaRef.current;
    if (!textarea) {
      setBody((prev) => prev + openTag + closeTag);
      return;
    }
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    const selected = body.substring(start, end);
    const replacement = openTag + selected + closeTag;
    const nextVal = body.substring(0, start) + replacement + body.substring(end);
    setBody(nextVal);
    const newPos = start + openTag.length + selected.length;
    window.requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(newPos, newPos);
    });
  }

  function handleLoadTemplate(tmpl: EmailTemplateItem) {
    setActiveTemplateId(tmpl.id);
    setSubject(tmpl.subject ?? '');
    setBody(tmpl.body ?? '');
    toast.success('Template caricato nel compositore!');
  }

  function handleSingleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedManual = manualEmail.trim();
    const trimmedSubject = subject.trim();
    const trimmedBody = body.trim();

    if (!selectedClient && !trimmedManual) {
      toast.warning('Seleziona un cliente o digita un indirizzo email manuale.');
      return;
    }
    if (selectedClient && (!selectedClient.email || !selectedClient.email.trim())) {
      toast.warning('Il cliente selezionato non ha un indirizzo email salvato.');
      return;
    }
    if (!trimmedSubject || !trimmedBody) {
      toast.warning('Completa Oggetto e Messaggio prima di inviare.');
      return;
    }

    sendSingleMutation.mutate({
      userId: selectedClient ? selectedClient.id : null,
      email: selectedClient ? null : trimmedManual,
      subject: trimmedSubject,
      body: formatEmailBody(trimmedBody),
    });
  }

  function handleOpenBulkModal() {
    if (!subject.trim() || !body.trim()) {
      toast.warning("Completa Oggetto e Messaggio prima dell'invio massivo.");
      return;
    }
    setBulkModalOpen(true);
  }

  function handleConfirmBulkSend() {
    sendAllMutation.mutate({
      subject: subject.trim(),
      body: formatEmailBody(body.trim()),
    });
  }

  const composerModeHint = useMemo(() => {
    if (selectedClient) {
      const name =
        selectedClient.fullName ||
        `${selectedClient.firstName ?? ''} ${selectedClient.lastName ?? ''}`.trim();
      return `Invio singolo a ${name}`;
    }
    if (manualEmail.trim()) {
      return 'Invio singolo a indirizzo esterno';
    }
    return 'Seleziona un destinatario o prepara un invio massivo';
  }, [selectedClient, manualEmail]);

  const previewData = useMemo(() => {
    let sampleName = 'Mario Rossi';
    let recipientLabel = 'Mario Rossi (esempio)';

    if (selectedClient) {
      sampleName =
        selectedClient.firstName || selectedClient.fullName || 'Cliente';
      const full = `${selectedClient.lastName ?? ''} ${selectedClient.firstName ?? ''}`.trim();
      recipientLabel = selectedClient.email
        ? `${full} <${selectedClient.email}>`
        : full;
    } else if (manualEmail.trim()) {
      sampleName = 'Cliente';
      recipientLabel = manualEmail.trim();
    }

    const previewSubject =
      subject.trim().replace(/\{name\}/gi, sampleName) || '(Nessun oggetto)';
    const formattedBody = formatEmailBody(body).replace(
      /\{name\}/gi,
      escapeHtml(sampleName),
    );

    const srcDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:20px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.6;color:#111827;background:#ffffff;}
      a{color:#4f46e5;}
    </style></head><body>${
      formattedBody ||
      '<span style="color:#9ca3af;">Nessun contenuto da visualizzare...</span>'
    }</body></html>`;

    return { recipientLabel, previewSubject, srcDoc };
  }, [selectedClient, manualEmail, subject, body]);

  const isSending = sendSingleMutation.isPending || sendAllMutation.isPending;

  return (
    <div className="app-page">
      {/* PAGE HEADER */}
      <div className="page-header">
        <div className="flex items-start gap-3.5">
          <div className="hidden sm:flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary border border-primary/25 shadow-sm">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h1 className="page-title">Comunicazioni Email</h1>
            <p className="page-subtitle">
              Invia messaggi personalizzati ai tuoi clienti, a indirizzi esterni o comunicazioni massive.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-surface-border bg-surface px-3 py-2 text-xs text-foreground-muted tabular-nums">
            <span
              className={`w-2 h-2 rounded-full ${
                clientsQuery.isLoading
                  ? 'bg-primary animate-pulse'
                  : clientsQuery.isError
                    ? 'bg-red-500'
                    : validEmailClientsCount > 0
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
              }`}
            />
            {clientsQuery.isLoading ? (
              <span>Caricamento destinatari...</span>
            ) : clientsQuery.isError ? (
              <span>Errore caricamento clienti</span>
            ) : (
              <span>
                <strong className="text-foreground">{validEmailClientsCount}</strong> /{' '}
                {allClients.length} clienti con email
              </span>
            )}
          </div>

          <Link
            to="/settings"
            className="btn-secondary text-xs min-h-9 px-3 py-1.5"
            title="Gestisci impostazioni SMTP e template"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-foreground-muted" />
            <span>Impostazioni</span>
          </Link>
        </div>
      </div>

      {/* MAIN GRID */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* COMPOSER (8 cols on xl) */}
        <div className="card xl:col-span-8 overflow-visible">
          <div className="flex items-center justify-between gap-3 border-b border-surface-border px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <PenLine className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-foreground leading-tight">
                  Nuovo Messaggio
                </h2>
                <p className="text-[11px] text-foreground-subtle">{composerModeHint}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={resetComposer}
              className="btn-ghost text-xs min-h-8 px-2.5 py-1"
              title="Pulisci tutti i campi"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Svuota</span>
            </button>
          </div>

          <form onSubmit={handleSingleSubmit} className="p-5 space-y-5">
            {/* RECIPIENT SELECTOR */}
            <div className="rounded-xl border border-surface-border bg-background/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-foreground-subtle flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-primary" />
                  Destinatario
                </span>
                <span className="text-[11px] text-foreground-subtle">
                  Scegli un iscritto oppure digita un&apos;email
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Client Search */}
                <div ref={clientSearchRef} className="relative">
                  <label
                    htmlFor="recipient-client-search"
                    className="block text-xs font-medium text-foreground-muted mb-1.5"
                  >
                    Cliente registrato
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-foreground-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="recipient-client-search"
                      type="text"
                      value={clientSearch}
                      disabled={Boolean(manualEmail.trim())}
                      onFocus={() => setClientDropdownOpen(true)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setClientSearch(val);
                        if (selectedClient && !val.trim()) {
                          setSelectedClient(null);
                        }
                        setClientDropdownOpen(true);
                      }}
                      className="input pl-9 pr-9"
                      placeholder="Cerca nome, cognome, #codice o CF..."
                      autoComplete="off"
                    />
                    {selectedClient && (
                      <button
                        type="button"
                        onClick={handleClearClient}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                        title="Rimuovi cliente"
                        aria-label="Rimuovi cliente selezionato"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {clientDropdownOpen && !manualEmail.trim() && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-60 overflow-y-auto rounded-xl border border-surface-border bg-surface shadow-xl divide-y divide-surface-border/40">
                      {filteredClients.length === 0 ? (
                        <div className="p-4 text-xs text-foreground-muted text-center">
                          Nessun cliente trovato
                        </div>
                      ) : (
                        filteredClients.map((u) => {
                          const code = u.clientCode ? `#${u.clientCode}` : '';
                          const fullName = `${u.lastName ?? ''} ${u.firstName ?? ''}`.trim();
                          const hasEmail = Boolean(u.email && u.email.trim());
                          const initials = getInitials(u.firstName, u.lastName);
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => handleSelectClient(u)}
                              className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-surface-hover transition-colors flex items-center gap-3"
                            >
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary font-semibold text-[11px]">
                                {initials}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  {code && (
                                    <span className="text-[10px] font-mono text-foreground-subtle">
                                      {code}
                                    </span>
                                  )}
                                  <span className="font-medium text-foreground truncate">
                                    {fullName}
                                  </span>
                                </div>
                                {hasEmail ? (
                                  <span className="text-foreground-muted text-[11px] block truncate">
                                    {u.email}
                                  </span>
                                ) : (
                                  <span className="text-red-400 text-[11px] block font-medium">
                                    Nessuna email salvata
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Manual Email */}
                <div>
                  <label
                    htmlFor="recipient-manual"
                    className="block text-xs font-medium text-foreground-muted mb-1.5"
                  >
                    Email manuale esterna
                  </label>
                  <div className="relative">
                    <AtSign className="w-4 h-4 text-foreground-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="recipient-manual"
                      type="email"
                      value={manualEmail}
                      disabled={Boolean(selectedClient)}
                      onChange={(e) => {
                        setManualEmail(e.target.value);
                        if (e.target.value.trim()) {
                          setSelectedClient(null);
                          setClientSearch('');
                        }
                      }}
                      className="input pl-9"
                      placeholder="es. mario.rossi@mail.com"
                    />
                  </div>
                </div>
              </div>

              {/* Selected Client Badge */}
              {selectedClient && (
                <div
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs ${
                    selectedClient.email && selectedClient.email.trim()
                      ? 'border-primary/30 bg-primary/10 text-foreground'
                      : 'border-red-500/30 bg-red-500/10 text-foreground'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/20 text-primary font-bold text-[11px]">
                      {getInitials(selectedClient.firstName, selectedClient.lastName)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {selectedClient.clientCode ? `#${selectedClient.clientCode} · ` : ''}
                        {`${selectedClient.lastName ?? ''} ${selectedClient.firstName ?? ''}`.trim()}
                      </div>
                      <div className="text-[11px] text-foreground-muted truncate">
                        {selectedClient.email || 'Indirizzo email mancante'}
                      </div>
                    </div>
                  </div>

                  {selectedClient.email && selectedClient.email.trim() ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                      <Check className="w-3 h-3" />
                      Email valida
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-400">
                      <AlertCircle className="w-3 h-3" />
                      Nessuna email
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* SUBJECT */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="email-subject"
                  className="block text-xs font-medium text-foreground-muted"
                >
                  Oggetto dell&apos;email
                </label>
                <span className="text-[11px] text-foreground-subtle tabular-nums">
                  {subject.length} {subject.length === 1 ? 'carattere' : 'caratteri'}
                </span>
              </div>
              <input
                id="email-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="input font-medium"
                placeholder="Es. Aggiornamento orari o scadenza abbonamento..."
              />
            </div>

            {/* BODY EDITOR & PREVIEW */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="email-body"
                  className="block text-xs font-medium text-foreground-muted"
                >
                  Contenuto del messaggio
                </label>

                <div
                  className="inline-flex items-center rounded-lg border border-surface-border bg-background p-0.5 text-xs"
                  role="tablist"
                  aria-label="Modalità compositore"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorTab === 'write'}
                    onClick={() => setEditorTab('write')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                      editorTab === 'write'
                        ? 'bg-surface text-foreground shadow-sm'
                        : 'text-foreground-muted hover:text-foreground'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5 text-primary" />
                    <span>Scrivi</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorTab === 'preview'}
                    onClick={() => setEditorTab('preview')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                      editorTab === 'preview'
                        ? 'bg-surface text-foreground shadow-sm'
                        : 'text-foreground-muted hover:text-foreground'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Anteprima</span>
                  </button>
                </div>
              </div>

              {editorTab === 'write' ? (
                <>
                  {/* Formatting Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border bg-surface-hover/40 px-2.5 py-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => insertAtCursor('<b>', '</b>')}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                        title="Grassetto"
                      >
                        <Bold className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Grassetto</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAtCursor('<i>', '</i>')}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                        title="Corsivo"
                      >
                        <Italic className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Corsivo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAtCursor('<br>')}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                        title="A capo HTML"
                      >
                        <CornerDownLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">A capo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertAtCursor('<a href="https://">', '</a>')}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                        title="Collegamento"
                      >
                        <LinkIcon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Link</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => insertAtCursor('{name}')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
                      title="Inserisci segnaposto nome cliente"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Inserisci {'{name}'}</span>
                    </button>
                  </div>

                  {/* Textarea */}
                  <textarea
                    id="email-body"
                    ref={textareaRef}
                    required
                    rows={11}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="input font-sans leading-relaxed resize-y min-h-[240px]"
                    placeholder={
                      'Scrivi qui il tuo messaggio...\n\nPuoi usare testo semplice oppure tag HTML come <b>grassetto</b>, <br> per andare a capo, o il segnaposto {name} per personalizzare il saluto.'
                    }
                  />
                </>
              ) : (
                /* Live Preview (sandboxed iframe) */
                <div className="rounded-xl border border-surface-border overflow-hidden bg-surface">
                  <div className="border-b border-surface-border bg-surface-hover/40 px-4 py-2.5 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-foreground-subtle w-14 shrink-0">A:</span>
                      <span className="font-medium text-foreground truncate">
                        {previewData.recipientLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-foreground-subtle w-14 shrink-0">Oggetto:</span>
                      <span className="font-semibold text-foreground truncate">
                        {previewData.previewSubject}
                      </span>
                    </div>
                  </div>
                  <iframe
                    sandbox=""
                    title="Anteprima email"
                    srcDoc={previewData.srcDoc}
                    className="w-full min-h-[280px] bg-white border-0 block"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-foreground-subtle pt-0.5">
                <span>HTML supportato · Testo semplice converte automaticamente gli a capo</span>
                <span className="tabular-nums">
                  {body.length} {body.length === 1 ? 'carattere' : 'caratteri'}
                </span>
              </div>
            </div>

            {/* ACTIONS */}
            <div className="pt-4 border-t border-surface-border flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-foreground-subtle flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Invio singolo immediato o broadcast asincrono in coda</span>
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSending}
                  onClick={handleOpenBulkModal}
                  className="btn-secondary"
                >
                  <Users className="w-4 h-4 text-amber-400" />
                  <span>Invia a Tutti i Clienti</span>
                </button>
                <button type="submit" disabled={isSending} className="btn-primary">
                  <Send className="w-4 h-4" />
                  <span>
                    {sendSingleMutation.isPending ? 'Invio...' : 'Invia Email'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* TEMPLATES SIDEBAR (4 cols on xl) */}
        <div className="card xl:col-span-4">
          <div className="flex items-center justify-between gap-3 border-b border-surface-border px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-surface-hover text-primary">
                <LayoutTemplate className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-foreground leading-tight">
                  Template Rapidi
                </h2>
                <p className="text-[11px] text-foreground-subtle">
                  Clicca per caricare nel compositore
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-surface-hover text-foreground-muted text-xs font-medium tabular-nums">
              {filteredTemplates.length}
            </span>
          </div>

          <div className="p-4 space-y-3">
            {/* Search templates */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-foreground-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                className="input min-h-9 py-1.5 pl-8 text-xs"
                placeholder="Filtra template..."
                autoComplete="off"
              />
            </div>

            {/* Templates List */}
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
              {templatesQuery.isLoading ? (
                <>
                  <div className="h-20 w-full rounded-xl bg-surface-hover/50 animate-pulse" />
                  <div className="h-20 w-full rounded-xl bg-surface-hover/50 animate-pulse" />
                  <div className="h-20 w-full rounded-xl bg-surface-hover/50 animate-pulse" />
                </>
              ) : filteredTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-8 text-foreground-muted">
                  <FileSearch className="w-5 h-5 mb-2 opacity-60" />
                  <p className="text-xs font-medium text-foreground">
                    Nessun template trovato
                  </p>
                  <p className="text-[11px] text-foreground-subtle">
                    Prova a modificare la ricerca
                  </p>
                </div>
              ) : (
                filteredTemplates.map((tmpl) => {
                  const isActive =
                    activeTemplateId !== null &&
                    String(activeTemplateId) === String(tmpl.id);
                  return (
                    <button
                      key={tmpl.id}
                      type="button"
                      onClick={() => handleLoadTemplate(tmpl)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-all duration-150 group ${
                        isActive
                          ? 'border-primary/60 bg-primary/10 ring-1 ring-primary/30'
                          : 'border-surface-border bg-background/40 hover:border-primary/40 hover:bg-surface-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                            tmpl.colorClass || 'text-primary'
                          }`}
                        >
                          {renderTemplateIcon(tmpl.icon)}
                          <span>{tmpl.category || 'Altro'}</span>
                        </span>
                        <span className="text-[10px] font-medium text-foreground-subtle group-hover:text-primary transition-colors">
                          {isActive ? 'Attivo' : 'Carica'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug">
                        {tmpl.name}
                      </p>
                      <p className="text-[11px] text-foreground-muted truncate mt-1">
                        {tmpl.subject || ''}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BULK SEND CONFIRMATION MODAL */}
      <Dialog open={bulkModalOpen} onOpenChange={setBulkModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/25">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle>Conferma Invio Massivo</DialogTitle>
                <p className="text-xs text-foreground-muted">
                  Operazione broadcast in background
                </p>
              </div>
            </div>
          </DialogHeader>

          <p className="text-sm text-foreground-muted leading-relaxed">
            Sei sicuro di voler inviare questa email a{' '}
            <strong className="text-foreground">tutti i clienti</strong> della palestra con un indirizzo email valido?
          </p>

          <div className="rounded-xl border border-surface-border bg-background/60 p-3.5 text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-foreground-muted">Destinatari stimati</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 font-semibold tabular-nums">
                {validEmailClientsCount} clienti
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-foreground-muted shrink-0">Oggetto</span>
              <span className="font-medium text-foreground truncate max-w-[220px]">
                {subject.trim() || '-'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-surface-border/60">
              <span className="text-foreground-muted">Segnaposto</span>
              <span className="font-semibold text-primary">
                {'{name}'} → Nome Cliente
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-surface-border flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setBulkModalOpen(false)}
              className="btn-ghost"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={sendAllMutation.isPending}
              onClick={handleConfirmBulkSend}
              className="btn-primary bg-amber-500 hover:bg-amber-600 text-black font-semibold"
            >
              <Send className="w-4 h-4" />
              <span>
                {sendAllMutation.isPending ? 'Invio Massivo...' : 'Conferma e Invia'}
              </span>
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
