import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Button } from '@core/components/ui/button';
import { formatCurrency } from '@core/utils/format';
import { coursesApi } from '@features/courses/api';
import { subscriptionsApi } from '@features/subscriptions/api';
import { membersApi } from '../api';
import { calculateCertificateExpiry, calculateFiscalCode, fetchProvinces } from '../fiscalCode';
import type { DossierProgress, Member } from '../types';
import { memberDetailApi, type MemberSubscription, type MemberVoucher } from './api';

/* ---------- 1. Assign Subscription Modal ---------- */
export function AssignSubscriptionModal({
  open,
  onOpenChange,
  userId,
  vouchers,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  vouchers: MemberVoucher[];
  onSuccess: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [typeId, setTypeId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [totalEntries, setTotalEntries] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [price, setPrice] = useState('0');
  const [discount, setDiscount] = useState('');
  const [paid, setPaid] = useState('true');
  const [method, setMethod] = useState('CASH');
  const [voucherId, setVoucherId] = useState('');
  const [saving, setSaving] = useState(false);

  const typesQuery = useQuery({
    queryKey: ['subscription-types'],
    queryFn: subscriptionsApi.listTypes,
    enabled: open,
  });
  const coursesQuery = useQuery({
    queryKey: ['courses'],
    queryFn: coursesApi.listCourses,
    enabled: open,
  });

  const types = typesQuery.data ?? [];
  const courses = coursesQuery.data ?? [];
  const activeCourses = courses.filter((c) => c.active);
  const selectedType = types.find((t) => t.id === typeId);

  useEffect(() => {
    if (open && types.length > 0 && !typeId) {
      const first = types[0]!;
      setTypeId(first.id);
      setPrice(String(first.defaultPrice ?? 0));
      setTotalEntries(first.totalEntries ? String(first.totalEntries) : '');
      setCourseId(
        first.type === 'ASSICURAZIONE'
          ? ''
          : (first.courseId ?? activeCourses[0]?.id ?? ''),
      );
      if (first.forcedExpiry) {
        setEndDate(first.forcedExpiry);
      } else if (first.validityDays) {
        const d = new Date(`${startDate}T00:00:00`);
        d.setDate(d.getDate() + first.validityDays);
        setEndDate(d.toISOString().slice(0, 10));
      }
    }
  }, [open, types, typeId, startDate, activeCourses]);

  const handleTypeChange = (nextId: string) => {
    setTypeId(nextId);
    const t = types.find((x) => x.id === nextId);
    if (!t) return;
    setPrice(String(t.defaultPrice ?? 0));
    setTotalEntries(t.totalEntries ? String(t.totalEntries) : '');
    setCourseId(
      t.type === 'ASSICURAZIONE'
        ? ''
        : (t.courseId ?? activeCourses[0]?.id ?? ''),
    );
    if (t.forcedExpiry) {
      setEndDate(t.forcedExpiry);
    } else if (t.validityDays) {
      const d = new Date(`${startDate}T00:00:00`);
      d.setDate(d.getDate() + t.validityDays);
      setEndDate(d.toISOString().slice(0, 10));
    }
  };

  const gross = Math.max(Number(price) || 0, 0);
  const disc = Math.min(Math.max(Number(discount) || 0, 0), gross);
  const net = Math.max(gross - disc, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await memberDetailApi.createSubscription({
        userId,
        subscriptionTypeId: typeId,
        courseId: selectedType?.type === 'ASSICURAZIONE' ? null : (courseId || null),
        totalEntries: selectedType?.type === 'PACCHETTO' && totalEntries ? Number(totalEntries) : null,
        startDate,
        endDate,
        price: gross,
        discountAmount: disc,
        paid: paid === 'true',
        paymentMethod: paid === 'true' ? method : null,
        voucherId: method === 'VOUCHER' && voucherId ? voucherId : null,
      });
      toast.success('Abbonamento assegnato con successo');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore assegnazione abbonamento');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Assegna Abbonamento</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Piano</label>
            <select value={typeId} onChange={(e) => handleTypeChange(e.target.value)} required className="input">
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({formatCurrency(t.defaultPrice)})
                </option>
              ))}
            </select>
          </div>

          {selectedType?.type !== 'ASSICURAZIONE' && activeCourses.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Corso</label>
              <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="input">
                <option value="">-- Nessun corso --</option>
                {activeCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedType?.type === 'PACCHETTO' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Numero di Ingressi Inclusi</label>
              <input
                type="number"
                min="1"
                value={totalEntries}
                onChange={(e) => setTotalEntries(e.target.value)}
                className="input"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Inizio</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Scadenza</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required className="input" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Prezzo di listino (€)</label>
              <input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Sconto (€)</label>
              <input type="number" step="0.01" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="input" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded border border-surface-border bg-background-tertiary px-3 py-2 text-sm">
            <span className="text-foreground-muted">Totale da incassare</span>
            <strong className="text-primary">{formatCurrency(net)}</strong>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Stato Pagamento</label>
              <select value={paid} onChange={(e) => setPaid(e.target.value)} className="input">
                <option value="true">Saldato</option>
                <option value="false">Da saldare</option>
              </select>
            </div>
            {paid === 'true' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Metodo</label>
                <select value={method} onChange={(e) => setMethod(e.target.value)} className="input">
                  <option value="CASH">Contanti</option>
                  <option value="CARD">Carta / Bancomat</option>
                  <option value="TRANSFER">Bonifico</option>
                  <option value="VOUCHER">Voucher</option>
                </select>
              </div>
            )}
          </div>

          {paid === 'true' && method === 'VOUCHER' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Seleziona Voucher</label>
              <select value={voucherId} onChange={(e) => setVoucherId(e.target.value)} className="input">
                <option value="">-- Seleziona un voucher --</option>
                {vouchers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name || v.code || 'Voucher'} ({formatCurrency(v.remainingAmount ?? v.cost ?? 0)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvataggio...' : paid === 'true' ? 'Conferma ed Incassa' : 'Assegna Abbonamento'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 2. Edit Subscription Modal ---------- */
export function EditSubscriptionModal({
  sub,
  onClose,
  onSuccess,
}: {
  sub: MemberSubscription | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [price, setPrice] = useState('');
  const [paid, setPaid] = useState('true');
  const [method, setMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sub) return;
    setStartDate(sub.startDate);
    setEndDate(sub.endDate);
    setPrice(String(sub.price));
    setPaid(String(sub.paid));
    setMethod(sub.paymentMethod ?? 'CASH');
    setNotes(sub.notes ?? '');
  }, [sub]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sub) return;
    setSaving(true);
    try {
      await memberDetailApi.updateSubscription(sub.id, {
        subscriptionTypeId: sub.subscriptionType?.id ?? sub.subscriptionTypeId ?? '',
        courseId: sub.courseId ?? null,
        startDate,
        endDate,
        price: Number(price),
        paid: paid === 'true',
        paymentMethod: method,
        notes: notes.trim() || null,
      });
      toast.success('Abbonamento aggiornato');
      onClose();
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore modifica abbonamento');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(sub)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Modifica Abbonamento</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Inizio</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Scadenza</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required className="input" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Prezzo (€)</label>
              <input type="number" step="0.01" min="0" value={price} onChange={(e) => setPrice(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Stato Pagamento</label>
              <select value={paid} onChange={(e) => setPaid(e.target.value)} className="input">
                <option value="true">Saldato</option>
                <option value="false">Da saldare</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Note</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvataggio...' : 'Salva Modifiche'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 3. Stop & Go Modal ---------- */
export function StopAndGoModal({
  sub,
  onClose,
  onSuccess,
}: {
  sub: MemberSubscription | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('CASH');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sub) return;
    setSaving(true);
    try {
      await memberDetailApi.stopAndGo(sub.id, { startDate, paymentMethod: method });
      toast.success('Stop & Go attivato');
      onClose();
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore attivazione Stop & Go');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(sub)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Attiva Stop&amp;Go</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div className="space-y-1.5 rounded-lg border border-surface-border bg-surface-hover/50 p-3.5">
            <p className="text-xs font-semibold text-foreground">
              {sub?.subscriptionType?.name ?? sub?.subscriptionTypeName ?? 'Abbonamento'}
            </p>
            <p className="text-xs text-foreground-muted">
              Sospende l&apos;accesso in palestra per <strong>1 mese</strong> e <strong>proroga la data di scadenza</strong> di 1 mese.
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Inizio Sospensione</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required className="input" />
          </div>
          <div className="flex items-center justify-between rounded border border-surface-border bg-background-tertiary px-3.5 py-2.5 text-sm">
            <span className="font-medium text-foreground-muted">Costo Servizio Stop&amp;Go</span>
            <strong className="text-base font-bold text-primary">€ 9,90</strong>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Metodo di Pagamento</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="input">
              <option value="CASH">Contanti</option>
              <option value="CARD">Carta / Bancomat</option>
              <option value="TRANSFER">Bonifico</option>
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Attivazione...' : 'Conferma ed Incassa 9,90 €'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 4. Delete Subscription Modal ---------- */
export function DeleteSubscriptionModal({
  sub,
  onClose,
  onSuccess,
}: {
  sub: MemberSubscription | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [deletePayment, setDeletePayment] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!sub) return;
    setDeleting(true);
    try {
      await memberDetailApi.deleteSubscription(sub.id, deletePayment);
      toast.success('Abbonamento eliminato');
      onClose();
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore eliminazione');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={Boolean(sub)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border bg-danger/5 px-6 py-4">
          <DialogTitle>Elimina Abbonamento</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 p-6">
          <p className="text-sm text-foreground-muted">
            Stai per eliminare l&apos;abbonamento{' '}
            <strong className="text-foreground">
              {sub?.subscriptionType?.name ?? sub?.subscriptionTypeName ?? 'Abbonamento'}
            </strong>.
          </p>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-surface-border bg-surface-hover/70 p-3.5 text-xs">
            <input
              type="checkbox"
              checked={deletePayment}
              onChange={(e) => setDeletePayment(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong className="block text-foreground">
                Elimina anche l&apos;incasso registrato ({sub ? formatCurrency(sub.price) : ''}) e la ricevuta
              </strong>
              <span className="mt-1 block text-foreground-muted">
                Se deselezionato, l&apos;abbonamento verrà cancellato ma l&apos;incasso rimarrà in contabilità.
              </span>
            </span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Annulla
            </Button>
            <Button type="button" variant="destructive" size="sm" disabled={deleting} onClick={() => void handleConfirm()}>
              {deleting ? 'Eliminazione...' : 'Elimina'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 5. Edit Client Modal ---------- */
export function EditClientModal({
  open,
  onOpenChange,
  member,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  member: Member;
  onSuccess: () => void;
}) {
  const [firstName, setFirstName] = useState(member.firstName);
  const [lastName, setLastName] = useState(member.lastName);
  const [email, setEmail] = useState(member.email ?? '');
  const [phone, setPhone] = useState(member.phone ?? '');
  const [birthDate, setBirthDate] = useState(member.birthDate ?? '');
  const [birthPlace, setBirthPlace] = useState(member.birthPlace ?? '');
  const [birthProvince, setBirthProvince] = useState(member.birthProvince ?? '');
  const [sex, setSex] = useState(member.sex ?? '');
  const [fiscalCode, setFiscalCode] = useState(member.fiscalCode ?? '');
  const [address, setAddress] = useState(member.address ?? '');
  const [parentName, setParentName] = useState(member.parentName ?? '');
  const [parentFiscalCode, setParentFiscalCode] = useState(member.parentFiscalCode ?? '');
  const [notes, setNotes] = useState(member.notes ?? '');
  const [saving, setSaving] = useState(false);

  const provincesQuery = useQuery({
    queryKey: ['municipalities', 'provinces'],
    queryFn: fetchProvinces,
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    setFirstName(member.firstName);
    setLastName(member.lastName);
    setEmail(member.email ?? '');
    setPhone(member.phone ?? '');
    setBirthDate(member.birthDate ?? '');
    setBirthPlace(member.birthPlace ?? '');
    setBirthProvince(member.birthProvince ?? '');
    setSex(member.sex ?? '');
    setFiscalCode(member.fiscalCode ?? '');
    setAddress(member.address ?? '');
    setParentName(member.parentName ?? '');
    setParentFiscalCode(member.parentFiscalCode ?? '');
    setNotes(member.notes ?? '');
  }, [open, member]);

  const handleRecalcCf = async () => {
    const cf = await calculateFiscalCode({
      firstName,
      lastName,
      birthDate,
      birthPlace,
      birthProvince,
      sex,
    });
    if (cf) setFiscalCode(cf);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await membersApi.update(member.id, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        birthDate: birthDate || undefined,
        birthPlace: birthPlace.trim() || undefined,
        birthProvince: birthProvince || undefined,
        sex: sex || undefined,
        fiscalCode: fiscalCode.trim().toUpperCase() || undefined,
        address: address.trim() || undefined,
        parentName: parentName.trim() || undefined,
        parentFiscalCode: parentFiscalCode.trim().toUpperCase() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success('Dati cliente aggiornati');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore aggiornamento');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto p-0">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Modifica Dati Cliente</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Nome *</label>
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Cognome *</label>
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Telefono</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data di Nascita</label>
              <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Luogo di nascita</label>
              <input value={birthPlace} onChange={(e) => setBirthPlace(e.target.value)} className="input" />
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
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-foreground-muted">Codice Fiscale</label>
              <button type="button" onClick={() => void handleRecalcCf()} className="text-[11px] font-semibold text-primary hover:underline">
                Calcola CF
              </button>
            </div>
            <input value={fiscalCode} onChange={(e) => setFiscalCode(e.target.value.toUpperCase())} className="input uppercase" />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Indirizzo</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="input" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Genitore / Tutore</label>
              <input value={parentName} onChange={(e) => setParentName(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">CF Genitore</label>
              <input value={parentFiscalCode} onChange={(e) => setParentFiscalCode(e.target.value.toUpperCase())} className="input uppercase" />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Note</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="input resize-none" />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvataggio...' : 'Salva'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 6. NFC Modal ---------- */
export function NfcModal({
  open,
  onOpenChange,
  member,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  member: Member;
  onSuccess: () => void;
}) {
  const [selectedUid, setSelectedUid] = useState('');
  const [saving, setSaving] = useState(false);

  const unassignedQuery = useQuery({
    queryKey: ['nfc', 'unassigned'],
    queryFn: memberDetailApi.getUnassignedNfc,
    enabled: open,
  });

  const tags = unassignedQuery.data ?? [];

  useEffect(() => {
    if (open && tags.length > 0 && !selectedUid) {
      setSelectedUid(tags[0]!.tagUid);
    }
  }, [open, tags, selectedUid]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUid) return;
    setSaving(true);
    try {
      await memberDetailApi.assignNfc(member.id, selectedUid);
      toast.success('Tag NFC assegnato');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore assegnazione NFC');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    try {
      await memberDetailApi.removeNfc(member.id);
      toast.success('Tag NFC rimosso');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore rimozione NFC');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Assegna Tag NFC</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleAssign(e)} className="space-y-4 p-6">
          {member.nfcTagUid && (
            <div className="flex items-center justify-between rounded-lg border border-surface-border bg-surface-hover/70 p-3">
              <div>
                <span className="block text-[11px] text-foreground-muted">Tag attualmente assegnato</span>
                <span className="font-mono text-sm font-bold text-primary">{member.nfcTagUid}</span>
              </div>
              <Button type="button" variant="ghost" size="sm" className="text-danger" onClick={() => void handleRemove()}>
                <Trash2 className="h-3.5 w-3.5" />
                Cancella Tag
              </Button>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Seleziona Tag rilevato</label>
            <select value={selectedUid} onChange={(e) => setSelectedUid(e.target.value)} required className="input">
              {tags.length === 0 ? (
                <option value="">Nessun tag rilevato disponibile</option>
              ) : (
                tags.map((t) => (
                  <option key={t.tagUid} value={t.tagUid}>
                    {t.tagUid}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving || !selectedUid}>
              {saving ? 'Assegnazione...' : 'Assegna Tag'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 7. Cert Modal ---------- */
export function CertModal({
  open,
  onOpenChange,
  member,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  member: Member;
  onSuccess: () => void;
}) {
  const [issuedDate, setIssuedDate] = useState(member.certIssuedDate ?? '');
  const [expiryDate, setExpiryDate] = useState(member.certExpiryDate ?? '');
  const [file, setFile] = useState<File | undefined>();
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetExpiry = expiryDate || calculateCertificateExpiry(new Date().toISOString().slice(0, 10));
    setSaving(true);
    try {
      await membersApi.uploadCertificate(member.id, {
        issuedDate: issuedDate || undefined,
        expiryDate: targetExpiry,
        file,
      });
      toast.success('Certificato medico aggiornato');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio certificato');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Certificato Medico</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data emissione</label>
              <input
                type="date"
                value={issuedDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setIssuedDate(v);
                  if (v) setExpiryDate(calculateCertificateExpiry(v));
                }}
                className="input"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data scadenza</label>
              <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="input" />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">File (opzionale)</label>
            <input type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0])} className="input" />
            {member.certFilePath && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-surface-border bg-surface-active p-2.5 text-xs">
                <span>Un file è già caricato</span>
                <a href={member.certFilePath} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium text-primary hover:underline">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Apri attuale
                </a>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvataggio...' : 'Salva'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 8. Docs Modal ---------- */
export function DocsModal({
  open,
  onOpenChange,
  userId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  onSuccess: () => void;
}) {
  const [front, setFront] = useState<File | undefined>();
  const [back, setBack] = useState<File | undefined>();
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await membersApi.uploadDocuments(userId, front, back);
      toast.success('Documenti caricati');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore caricamento documenti');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Documenti Cliente</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Documento fronte</label>
            <input type="file" accept="image/*,.pdf" onChange={(e) => setFront(e.target.files?.[0])} className="input" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Documento retro</label>
            <input type="file" accept="image/*,.pdf" onChange={(e) => setBack(e.target.files?.[0])} className="input" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving || (!front && !back)}>
              {saving ? 'Caricamento...' : 'Salva'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 9. Voucher Modal ---------- */
export function VoucherModal({
  open,
  onOpenChange,
  userId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  onSuccess: () => void;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [cost, setCost] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await memberDetailApi.createVoucher(userId, {
        name: name.trim() || null,
        code: code.trim() || null,
        cost: cost ? Number(cost) : null,
        startDate: startDate || null,
        endDate: endDate || null,
      });
      toast.success('Voucher aggiunto');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore creazione voucher');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Aggiungi Voucher</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Nome (opzionale)</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Codice (opzionale)</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} className="input" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Costo (€) (opzionale)</label>
            <input type="number" step="0.01" min="0" value={cost} onChange={(e) => setCost(e.target.value)} className="input" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Inizio (opzionale)</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Fine (opzionale)</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              Salva
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 10. Monitoring Modal ---------- */
export function MonitoringModal({
  open,
  onOpenChange,
  userId,
  editing,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  editing: DossierProgress | null;
  onSuccess: () => void;
}) {
  const [recordedDate, setRecordedDate] = useState(new Date().toISOString().slice(0, 10));
  const [weight, setWeight] = useState('');
  const [fat, setFat] = useState('');
  const [muscle, setMuscle] = useState('');
  const [progressNotes, setProgressNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setRecordedDate(editing.recordedDate);
      setWeight(editing.weight != null ? String(editing.weight) : '');
      setFat(editing.bodyFatPercentage != null ? String(editing.bodyFatPercentage) : '');
      setMuscle(editing.muscleMass != null ? String(editing.muscleMass) : '');
      setProgressNotes(editing.progressNotes ?? '');
    } else {
      setRecordedDate(new Date().toISOString().slice(0, 10));
      setWeight('');
      setFat('');
      setMuscle('');
      setProgressNotes('');
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('recordedDate', recordedDate);
      if (weight) fd.append('weight', weight);
      if (fat) fd.append('bodyFatPercentage', fat);
      if (muscle) fd.append('muscleMass', muscle);
      if (progressNotes) fd.append('progressNotes', progressNotes);
      if (editing) {
        await memberDetailApi.updateProgress(userId, editing.id, fd);
      } else {
        await memberDetailApi.addProgress(userId, fd);
      }
      toast.success('Controllo salvato');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio controllo');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>{editing ? 'Modifica Controllo' : 'Nuovo Controllo'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Controllo *</label>
              <input type="date" value={recordedDate} onChange={(e) => setRecordedDate(e.target.value)} required className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Peso (kg)</label>
              <input type="number" step="0.01" min="0" value={weight} onChange={(e) => setWeight(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Massa Grassa (%)</label>
              <input type="number" step="0.01" min="0" max="100" value={fat} onChange={(e) => setFat(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Massa Muscolare (kg)</label>
              <input type="number" step="0.01" min="0" value={muscle} onChange={(e) => setMuscle(e.target.value)} className="input" />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Progressi Rilevati</label>
            <textarea rows={3} value={progressNotes} onChange={(e) => setProgressNotes(e.target.value)} className="input resize-none" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              Salva Controllo
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- 11. Program Modal ---------- */
export function ProgramModal({
  open,
  onOpenChange,
  userId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [startDate, setStartDate] = useState('');
  const [reviewDate, setReviewDate] = useState('');
  const [changesMade, setChangesMade] = useState('');
  const [coachName, setCoachName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      if (file) fd.append('file', file);
      if (startDate) fd.append('startDate', startDate);
      if (reviewDate) fd.append('reviewDate', reviewDate);
      if (changesMade) fd.append('changesMade', changesMade);
      if (coachName) fd.append('coachName', coachName);
      await memberDetailApi.addProgram(userId, fd);
      toast.success('Scheda salvata');
      onOpenChange(false);
      onSuccess();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore salvataggio scheda');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 overflow-hidden">
        <DialogHeader className="border-b border-surface-border px-6 py-4">
          <DialogTitle>Aggiungi Scheda di Allenamento</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">File Scheda (PDF / Immagine)</label>
            <input type="file" accept=".pdf,image/*,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="input" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Inizio Scheda</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Data Revisione</label>
              <input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} className="input" />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Modifiche / Descrizione</label>
            <textarea rows={3} value={changesMade} onChange={(e) => setChangesMade(e.target.value)} className="input resize-none" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-foreground-muted">Coach Responsabile</label>
            <input value={coachName} onChange={(e) => setCoachName(e.target.value)} className="input" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" disabled={saving}>
              Salva Scheda
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
