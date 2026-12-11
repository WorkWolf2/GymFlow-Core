import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { membersApi } from './api';
import { calculateCertificateExpiry, calculateFiscalCode, fetchProvinces } from './fiscalCode';
import { useMemberMutations } from './hooks';
import type { Member } from './types';

export function MemberFormPage() {
  const navigate = useNavigate();
  const { createMember } = useMemberMutations();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [birthProvince, setBirthProvince] = useState('');
  const [sex, setSex] = useState('');
  const [fiscalCode, setFiscalCode] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentFiscalCode, setParentFiscalCode] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [avatarFile, setAvatarFile] = useState<File | undefined>();
  const [certIssuedDate, setCertIssuedDate] = useState('');
  const [certExpiryDate, setCertExpiryDate] = useState('');
  const [certFile, setCertFile] = useState<File | undefined>();
  const [docFrontFile, setDocFrontFile] = useState<File | undefined>();
  const [docBackFile, setDocBackFile] = useState<File | undefined>();

  const [submitting, setSubmitting] = useState(false);
  const [welcomeTarget, setWelcomeTarget] = useState<Member | null>(null);
  const [sendingWelcome, setSendingWelcome] = useState(false);

  const provincesQuery = useQuery({
    queryKey: ['municipalities', 'provinces'],
    queryFn: fetchProvinces,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      void calculateFiscalCode({
        firstName,
        lastName,
        birthDate,
        birthPlace,
        birthProvince,
        sex,
      }).then((cf) => {
        if (cf) setFiscalCode(cf);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [firstName, lastName, birthDate, birthPlace, birthProvince, sex]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let computedCf = fiscalCode.trim().toUpperCase();
      if (!computedCf) {
        const auto = await calculateFiscalCode({
          firstName,
          lastName,
          birthDate,
          birthPlace,
          birthProvince,
          sex,
        }).catch(() => null);
        if (auto) computedCf = auto;
      }

      const user = await createMember.mutateAsync({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate: birthDate || undefined,
        birthPlace: birthPlace.trim() || undefined,
        birthProvince: birthProvince || undefined,
        sex: sex || undefined,
        fiscalCode: computedCf || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        parentName: parentName.trim() || undefined,
        parentFiscalCode: parentFiscalCode.trim().toUpperCase() || undefined,
        notes: notes.trim() || undefined,
      });

      const uploads: Promise<unknown>[] = [];
      if (avatarFile) uploads.push(membersApi.uploadAvatar(user.id, avatarFile));
      if (docFrontFile || docBackFile) {
        uploads.push(membersApi.uploadDocuments(user.id, docFrontFile, docBackFile));
      }
      if ((certFile || certExpiryDate) && certExpiryDate) {
        uploads.push(
          membersApi.uploadCertificate(user.id, {
            issuedDate: certIssuedDate || undefined,
            expiryDate: certExpiryDate,
            file: certFile,
          }),
        );
      }

      if (uploads.length > 0) {
        try {
          await Promise.all(uploads);
        } catch {
          toast.warning('Il cliente è stato creato, ma si è verificato un errore nel caricamento dei file.');
        }
      }

      if (user.email) {
        setWelcomeTarget(user);
      } else {
        toast.info('Cliente creato correttamente. Nessuna email inviata: il cliente non ha un indirizzo email.');
        navigate(`/clients/${user.id}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore durante la creazione del cliente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendWelcome = async () => {
    if (!welcomeTarget) return;
    setSendingWelcome(true);
    try {
      await membersApi.sendWelcomeEmail(welcomeTarget.id);
      toast.success('Mail di benvenuto inviata correttamente.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Non è stato possibile inviare la mail di benvenuto.');
    } finally {
      setSendingWelcome(false);
      navigate(`/clients/${welcomeTarget.id}`);
    }
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="flex items-center gap-4">
        <Link
          to="/clients"
          className="rounded-full p-2 text-foreground-muted transition-colors hover:bg-surface-active hover:text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-xl font-semibold text-foreground">Nuovo Cliente</h1>
          <p className="text-sm text-foreground-muted">Inserisci i dati del nuovo cliente</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6 p-6">
          {/* Anagrafica */}
          <div>
            <h2 className="mb-4 text-base font-medium text-foreground">Anagrafica</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Nome *</label>
                <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="input" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Cognome *</label>
                <input type="text" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="input" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data di nascita</label>
                <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="input" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Luogo di nascita</label>
                <input
                  type="text"
                  value={birthPlace}
                  onChange={(e) => setBirthPlace(e.target.value)}
                  placeholder="Es. Cosenza, Rende"
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Provincia</label>
                <select value={birthProvince} onChange={(e) => setBirthProvince(e.target.value)} className="input">
                  <option value="">Seleziona provincia</option>
                  {(provincesQuery.data ?? []).map((p) => (
                    <option key={p.sigla} value={p.sigla}>
                      {p.sigla} – {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Sesso</label>
                <select value={sex} onChange={(e) => setSex(e.target.value)} className="input">
                  <option value="">Seleziona</option>
                  <option value="M">Maschile</option>
                  <option value="F">Femminile</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Codice Fiscale</label>
                <input
                  type="text"
                  value={fiscalCode}
                  onChange={(e) => setFiscalCode(e.target.value.toUpperCase())}
                  className="input uppercase"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                  Genitore / Tutore Legale (se minorenne)
                </label>
                <input
                  type="text"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="Nome e Cognome genitore"
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                  Codice Fiscale Genitore / Pagatore
                </label>
                <input
                  type="text"
                  value={parentFiscalCode}
                  onChange={(e) => setParentFiscalCode(e.target.value.toUpperCase())}
                  placeholder="Codice Fiscale genitore"
                  className="input uppercase"
                />
              </div>
            </div>
          </div>

          <hr className="border-surface-border" />

          {/* Contatti */}
          <div>
            <h2 className="mb-4 text-base font-medium text-foreground">Contatti</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Telefono</label>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="input" />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Indirizzo</label>
                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="input" />
              </div>
            </div>
          </div>

          <hr className="border-surface-border" />

          {/* Documenti e Certificati */}
          <div>
            <h2 className="mb-4 text-base font-medium text-foreground">Documenti e Certificati</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Foto Profilo (Avatar)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAvatarFile(e.target.files?.[0])}
                  className="input"
                />
              </div>
              <div className="space-y-4 md:col-span-2">
                <p className="text-xs font-medium text-foreground-muted">Certificato Medico</p>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data emissione</label>
                    <input
                      type="date"
                      value={certIssuedDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCertIssuedDate(val);
                        if (val) setCertExpiryDate(calculateCertificateExpiry(val));
                      }}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data scadenza</label>
                    <input
                      type="date"
                      value={certExpiryDate}
                      onChange={(e) => setCertExpiryDate(e.target.value)}
                      className="input"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-foreground-muted">File (opzionale)</label>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    onChange={(e) => setCertFile(e.target.files?.[0])}
                    className="input"
                  />
                </div>
                <p className="text-[10px] text-foreground-subtle">
                  Puoi registrare il certificato solo con le date, senza caricare un file.
                </p>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                  Documento d&apos;identità (Fronte)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setDocFrontFile(e.target.files?.[0])}
                  className="input"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">
                  Documento d&apos;identità (Retro)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setDocBackFile(e.target.files?.[0])}
                  className="input"
                />
              </div>
            </div>
          </div>

          <hr className="border-surface-border" />

          {/* Note */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Note libere</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Link to="/clients" className="btn-ghost">
              Annulla
            </Link>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Salvataggio...' : 'Salva Cliente'}
            </button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(welcomeTarget)}
        onOpenChange={(open) => {
          if (!open && welcomeTarget) navigate(`/clients/${welcomeTarget.id}`);
        }}
        title="Cliente creato con successo!"
        description={
          welcomeTarget ? `Vuoi inviare la mail di benvenuto a ${welcomeTarget.email}?` : undefined
        }
        confirmLabel="Sì, invia email"
        cancelLabel="Non ora"
        loading={sendingWelcome}
        onConfirm={handleSendWelcome}
      />
    </div>
  );
}
