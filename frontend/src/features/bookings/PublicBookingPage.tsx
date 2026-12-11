import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Clock3,
  ClockAlert,
  Lock,
  Mail,
  Phone,
  RotateCw,
  Scale,
  ShieldCheck,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { bookingsApi } from './api';

const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'] as const;
const MONTH_NAMES_SHORT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
] as const;

const DAY_NAMES_FULL = [
  'Domenica',
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
] as const;

const MONTH_NAMES_FULL = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
] as const;

function formatDateIso(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return `${DAY_NAMES_FULL[d.getDay()] ?? ''} ${d.getDate()} ${MONTH_NAMES_FULL[d.getMonth()] ?? ''}`;
}

function getNextHour(slot: string): string {
  const h = Number.parseInt(slot.split(':')[0] ?? '0', 10);
  return `${String(h + 1).padStart(2, '0')}:00`;
}

function computeContrastForeground(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return '#ffffff';
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#09090b' : '#ffffff';
}

function buildGoogleCalendarUrl(
  gymName: string,
  dateIso: string,
  slot: string,
): string {
  const compactDate = dateIso.replace(/-/g, '');
  const startH = slot.replace(':', '');
  const endH = getNextHour(slot).replace(':', '');
  const dates = `${compactDate}T${startH}00/${compactDate}T${endH}00`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Allenamento - ${gymName}`,
    dates,
    details: 'Prenotazione ingresso effettuata tramite GymFlow',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function PublicBookingPage() {
  const { slug: paramSlug } = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const slug = paramSlug || searchParams.get('slug') || undefined;
  const gymIdParam = searchParams.get('gymId') || undefined;
  const qc = useQueryClient();

  const todayIso = formatDateIso(new Date());

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [nameErr, setNameErr] = useState(false);
  const [phoneErr, setPhoneErr] = useState(false);

  const [ticket, setTicket] = useState<{
    fullName: string;
    date: string;
    slot: string;
    phone: string;
  } | null>(null);

  const [legalModal, setLegalModal] = useState<'terms' | 'gdpr' | null>(null);

  const gymQuery = useQuery({
    queryKey: ['public-gym', slug ?? gymIdParam ?? 'default'],
    queryFn: () => bookingsApi.getPublicGym(slug, gymIdParam),
    retry: false,
  });

  const availabilityQuery = useQuery({
    queryKey: ['public-availability', slug ?? gymIdParam ?? 'default', selectedDate],
    queryFn: () => bookingsApi.getPublicAvailability(selectedDate, slug, gymIdParam),
    enabled: Boolean(selectedDate) && gymQuery.data?.publicBookingEnabled !== false,
    retry: false,
  });

  const bookMutation = useMutation({
    mutationFn: () =>
      bookingsApi.createPublicReservation(
        {
          gymId: gymQuery.data?.id,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          reservationDate: selectedDate,
          timeSlot: selectedSlot,
          notes: notes.trim() || undefined,
        },
        slug,
      ),
    onSuccess: () => {
      setTicket({
        fullName: fullName.trim(),
        date: selectedDate,
        slot: selectedSlot,
        phone: phone.trim(),
      });
      void qc.invalidateQueries({ queryKey: ['public-availability'] });
      toast.success('Prenotazione confermata!');
    },
    onError: (err: unknown) =>
      toast.error(err instanceof ApiError ? err.message : 'Errore prenotazione'),
  });

  const gym = gymQuery.data;
  const accent =
    gym?.bookingAccentColor && /^#[0-9a-fA-F]{6}$/.test(gym.bookingAccentColor)
      ? gym.bookingAccentColor
      : '#6366f1';
  const accentFg = computeContrastForeground(accent);

  const dayChips = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const iso = formatDateIso(d);
      return {
        iso,
        dayShort: i === 0 ? 'Oggi' : DAY_NAMES_SHORT[d.getDay()],
        dayNum: d.getDate(),
        monthShort: MONTH_NAMES_SHORT[d.getMonth()],
      };
    });
  }, []);

  const welcomeGreeting = useMemo(() => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Buongiorno! Indica il tuo orario di arrivo';
    if (h >= 12 && h < 18) return 'Buon pomeriggio! Indica il tuo orario di arrivo';
    return 'Buonasera! Indica il tuo orario di arrivo';
  }, []);

  const slots = availabilityQuery.data?.slots ?? [];
  const allPast =
    slots.length > 0 && slots.every((s) => s.isPast || s.status === 'PAST');

  function handleSelectDate(iso: string) {
    setSelectedDate(iso);
    setSelectedSlot('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDate || !selectedSlot) {
      toast.error('Seleziona un giorno e una fascia oraria prima di confermare.');
      return;
    }
    const invalidName = fullName.trim().length < 2;
    const invalidPhone = phone.trim().length < 5;
    setNameErr(invalidName);
    setPhoneErr(invalidPhone);
    if (invalidName || invalidPhone) return;
    bookMutation.mutate();
  }

  if (gym && !gym.publicBookingEnabled) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="card w-full max-w-md p-6 text-center space-y-3">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-hover">
            <Lock className="h-6 w-6 text-foreground-muted" />
          </div>
          <h1 className="text-lg font-bold text-foreground">
            Prenotazioni Online non attive
          </h1>
          <p className="text-sm text-foreground-muted">
            Le prenotazioni online non sono incluse nel piano attivo di {gym.name}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-foreground antialiased">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-surface-border bg-background/85 backdrop-blur-md px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="max-w-2xl lg:max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-surface border border-surface-border p-1">
              <img
                src="/images/logo.png"
                alt="Logo"
                className="w-full h-full object-contain rounded-sm"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-foreground tracking-tight flex items-center gap-2 leading-tight">
                <span className="truncate max-w-[170px] sm:max-w-none">
                  {gym?.name ?? 'GymFlow'}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live
                </span>
              </h1>
              <p className="text-xs sm:text-sm font-medium text-foreground-muted flex items-center gap-1.5 mt-0.5 truncate">
                <CalendarCheck
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: accent }}
                />
                <span className="truncate">Prenotazione Allenamento Libero</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-surface-border text-xs text-foreground-muted">
              <Activity className="w-3.5 h-3.5" style={{ color: accent }} />
              <span>Tempo reale</span>
            </div>
            <button
              type="button"
              disabled={!selectedDate}
              onClick={() => void availabilityQuery.refetch()}
              className="w-10 h-10 rounded-lg bg-surface border border-surface-border text-foreground-muted hover:text-foreground hover:bg-surface-hover flex items-center justify-center shrink-0 disabled:opacity-40"
              title="Aggiorna disponibilità"
            >
              <RotateCw
                className={`w-4 h-4 ${availabilityQuery.isFetching ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-2xl lg:max-w-3xl w-full mx-auto px-4 sm:px-6 py-5 lg:py-8 space-y-5">
        {/* Welcome Banner */}
        <div className="rounded-xl bg-surface border border-surface-border p-4 sm:p-6 shadow-card relative overflow-hidden">
          <div className="flex items-start justify-between gap-4 relative z-10">
            <div className="space-y-2.5">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold"
                style={{ backgroundColor: `${accent}20`, color: accent }}
              >
                <Zap className="w-3.5 h-3.5" />
                Accesso Rapido
              </span>

              <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                {welcomeGreeting}
              </h2>

              <p className="text-sm sm:text-base text-foreground-muted leading-relaxed">
                Bastano 30 secondi: scegli il giorno, indica l&apos;orario di arrivo e scrivi il tuo nome. Nessuna password o registrazione.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-foreground-muted">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background border border-surface-border">
                  <Clock className="w-3.5 h-3.5" style={{ color: accent }} />
                  Allenati senza limiti di tempo
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background border border-surface-border">
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Conferma subito
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-background border border-surface-border">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                  Posto riservato
                </span>
              </div>
            </div>

            <div
              className="hidden sm:flex w-11 h-11 rounded-xl items-center justify-center shrink-0 border"
              style={{
                backgroundColor: `${accent}20`,
                borderColor: `${accent}40`,
                color: accent,
              }}
            >
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* 3-Step Progress Bar */}
        <nav
          aria-label="Avanzamento prenotazione"
          className="rounded-xl bg-surface border border-surface-border p-2.5 shadow-card"
        >
          <div className="grid grid-cols-3 gap-2">
            <div
              className={`flex items-center justify-center sm:justify-start gap-2 px-3 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold ${
                selectedDate
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-primary/40 bg-primary/10 text-foreground'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  selectedDate ? 'bg-emerald-500 text-black' : ''
                }`}
                style={
                  !selectedDate
                    ? { backgroundColor: accent, color: accentFg }
                    : undefined
                }
              >
                {selectedDate ? '✓' : '1'}
              </span>
              <span className="truncate">Giorno</span>
            </div>

            <div
              className={`flex items-center justify-center sm:justify-start gap-2 px-3 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold ${
                !selectedDate
                  ? 'border-surface-border bg-background/60 text-foreground-subtle opacity-60'
                  : selectedSlot
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                    : 'border-primary/40 bg-primary/10 text-foreground'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  selectedSlot
                    ? 'bg-emerald-500 text-black'
                    : !selectedDate
                      ? 'bg-surface-hover text-foreground-muted'
                      : ''
                }`}
                style={
                  selectedDate && !selectedSlot
                    ? { backgroundColor: accent, color: accentFg }
                    : undefined
                }
              >
                {selectedSlot ? '✓' : '2'}
              </span>
              <span className="truncate">Orario</span>
            </div>

            <div
              className={`flex items-center justify-center sm:justify-start gap-2 px-3 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold ${
                selectedSlot
                  ? 'border-primary/40 bg-primary/10 text-foreground'
                  : 'border-surface-border bg-background/60 text-foreground-subtle opacity-60'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  !selectedSlot ? 'bg-surface-hover text-foreground-muted' : ''
                }`}
                style={
                  selectedSlot
                    ? { backgroundColor: accent, color: accentFg }
                    : undefined
                }
              >
                3
              </span>
              <span className="truncate">Dati</span>
            </div>
          </div>
        </nav>

        {/* STEP 1: DAY SELECTION */}
        <section className="rounded-xl bg-surface border border-surface-border p-4 sm:p-5 space-y-3.5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-foreground uppercase tracking-wider flex items-center gap-2.5">
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                style={{ backgroundColor: accent, color: accentFg }}
              >
                1
              </span>
              <span>Seleziona il Giorno</span>
            </h3>

            <label
              className="cursor-pointer text-xs sm:text-sm font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all shrink-0"
              style={{
                backgroundColor: `${accent}18`,
                borderColor: `${accent}40`,
                color: accent,
              }}
            >
              <Calendar className="w-4 h-4" />
              <span>Altra Data</span>
              <input
                type="date"
                min={todayIso}
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) handleSelectDate(e.target.value);
                }}
                className="sr-only"
              />
            </label>
          </div>

          <p className="text-sm text-foreground-muted">
            1. Tocca qui sotto il giorno in cui vuoi venire in palestra.
          </p>

          <div className="flex sm:grid sm:grid-cols-7 items-stretch gap-2.5 overflow-x-auto sm:overflow-visible pb-1">
            {dayChips.map((chip) => {
              const active = selectedDate === chip.iso;
              return (
                <button
                  key={chip.iso}
                  type="button"
                  onClick={() => handleSelectDate(chip.iso)}
                  style={
                    active
                      ? {
                          backgroundColor: accent,
                          borderColor: accent,
                          color: accentFg,
                        }
                      : undefined
                  }
                  className={`min-w-[74px] sm:min-w-0 flex flex-col items-center justify-center py-2.5 px-2 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'font-bold shadow-md'
                      : 'bg-background border-surface-border text-foreground hover:bg-surface-hover'
                  }`}
                >
                  <span className="text-[11px] uppercase tracking-wider opacity-80">
                    {chip.dayShort}
                  </span>
                  <span className="text-lg font-extrabold leading-tight my-0.5">
                    {chip.dayNum}
                  </span>
                  <span className="text-[10px] opacity-75">{chip.monthShort}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* STEP 2: TIME SLOTS */}
        {selectedDate && (
          <section className="rounded-xl bg-surface border border-surface-border p-4 sm:p-5 space-y-4 shadow-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <h3 className="text-sm sm:text-base font-semibold text-foreground uppercase tracking-wider flex items-center gap-2.5">
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: accent, color: accentFg }}
                >
                  2
                </span>
                <span>Seleziona la Fascia Oraria</span>
              </h3>
              <div
                className="text-sm font-mono font-semibold pl-8 sm:pl-0"
                style={{ color: accent }}
              >
                {formatDisplayDate(selectedDate)}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 px-3.5 py-2.5 rounded-lg bg-background border border-surface-border text-xs">
              <span className="text-foreground-subtle font-semibold text-[11px] uppercase tracking-wider hidden sm:inline">
                Stato posti:
              </span>
              <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span>Posti liberi</span>
              </div>
              <div className="flex items-center gap-1.5 text-amber-400 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span>Si sta riempiendo</span>
              </div>
              <div className="flex items-center gap-1.5 text-red-400 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                <span>Quasi pieno</span>
              </div>
            </div>

            {allPast && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-center text-xs text-red-300 font-medium">
                Tutte le fasce orarie per questa data sono già trascorse. Seleziona un altro giorno qui sopra.
              </div>
            )}

            {availabilityQuery.isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 rounded-lg bg-background border border-surface-border animate-pulse"
                  />
                ))}
              </div>
            ) : availabilityQuery.isError ? (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-center text-xs text-red-300 font-medium">
                Impossibile caricare le fasce orarie. Verifica il link della palestra.
              </div>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {slots.map((slot) => {
                const isPast = slot.isPast || slot.status === 'PAST';
                const isSelected = !isPast && slot.timeSlot === selectedSlot;

                let dotClass = 'bg-emerald-400';
                let badgeClass = 'bg-emerald-500/15 text-emerald-400';
                let statusText = 'Posti liberi';
                if (isPast) {
                  dotClass = 'bg-foreground-subtle';
                  badgeClass = 'bg-surface-hover text-foreground-subtle';
                  statusText = 'Orario passato';
                } else if (slot.status === 'MEDIUM') {
                  dotClass = 'bg-amber-400';
                  badgeClass = 'bg-amber-500/15 text-amber-400';
                  statusText = 'Si sta riempiendo';
                } else if (slot.status === 'HIGH') {
                  dotClass = 'bg-red-400';
                  badgeClass = 'bg-red-500/15 text-red-400';
                  statusText = 'Quasi pieno!';
                }

                const countLabel = isPast
                  ? 'Chiusa'
                  : slot.count === 0
                    ? 'Libera'
                    : `${slot.count} prenotati`;

                return (
                  <button
                    key={slot.timeSlot}
                    type="button"
                    disabled={isPast}
                    onClick={() => setSelectedSlot(slot.timeSlot)}
                    style={
                      isSelected
                        ? {
                            borderColor: accent,
                            backgroundColor: `${accent}20`,
                          }
                        : undefined
                    }
                    className={`rounded-lg border p-3.5 select-none flex flex-col justify-between gap-2.5 text-left transition-all ${
                      isPast
                        ? 'opacity-40 cursor-not-allowed bg-background/40 border-dashed border-surface-border'
                        : 'bg-background border-surface-border hover:bg-surface-hover cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <div
                        className={`font-mono font-semibold text-base flex items-center gap-1.5 ${
                          isPast
                            ? 'text-foreground-subtle line-through'
                            : 'text-foreground'
                        }`}
                      >
                        {isPast ? (
                          <ClockAlert className="w-4 h-4 text-foreground-subtle" />
                        ) : (
                          <Clock3 className="w-4 h-4" style={{ color: accent }} />
                        )}
                        <span>{slot.timeSlotLabel || slot.timeSlot}</span>
                      </div>
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} />
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-surface-border w-full">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold truncate ${badgeClass}`}
                      >
                        {statusText}
                      </span>
                      <span className="text-[11px] font-mono text-foreground-subtle font-medium shrink-0">
                        {countLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            )}
          </section>
        )}

        {/* STEP 3: BOOKING DATA FORM */}
        {selectedDate && selectedSlot && (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded-xl bg-surface border border-surface-border p-4 sm:p-6 space-y-4 shadow-card relative overflow-hidden"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-semibold text-foreground uppercase tracking-wider flex items-center gap-2.5">
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: accent, color: accentFg }}
                >
                  3
                </span>
                <span>Inserisci i tuoi Dati</span>
              </h3>
              <span className="text-xs text-foreground-muted font-medium hidden sm:inline">
                Ultimo passaggio
              </span>
            </div>

            <div
              className="p-4 rounded-lg border flex items-center justify-between gap-3"
              style={{
                backgroundColor: `${accent}18`,
                borderColor: `${accent}40`,
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-11 h-11 rounded-lg flex items-center justify-center font-bold shrink-0"
                  style={{ backgroundColor: accent, color: accentFg }}
                >
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold text-foreground truncate">
                    Stai prenotando: {selectedSlot} - {getNextHour(selectedSlot)}
                  </div>
                  <div
                    className="text-xs sm:text-sm font-medium truncate"
                    style={{ color: accent }}
                  >
                    {formatDisplayDate(selectedDate)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot('')}
                className="text-xs font-semibold px-3 py-2 rounded-md bg-surface hover:bg-surface-hover border border-surface-border text-foreground-muted hover:text-foreground shrink-0"
              >
                Cambia
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground-muted mb-1.5">
                Nome e Cognome <span style={{ color: accent }}>*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-foreground-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (e.target.value.trim().length >= 2) setNameErr(false);
                  }}
                  placeholder="Scrivi nome e cognome (es. Mario Rossi)"
                  className="input pl-10 min-h-12 text-base"
                />
              </div>
              {nameErr && (
                <p className="mt-1.5 text-xs font-medium text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Inserisci il tuo nome e cognome per continuare.</span>
                </p>
              )}
            </div>

            <div>
              <label className="flex items-center justify-between text-sm font-medium text-foreground-muted mb-1.5">
                <span>
                  Numero di Telefono <span style={{ color: accent }}>*</span>
                </span>
                <span className="text-xs text-foreground-subtle font-normal">
                  Serve per la conferma
                </span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-foreground-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (e.target.value.trim().length >= 5) setPhoneErr(false);
                  }}
                  placeholder="Es. 333 1234567"
                  className="input pl-10 min-h-12 text-base font-mono"
                />
              </div>
              {phoneErr && (
                <p className="mt-1.5 text-xs font-medium text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Inserisci un numero di telefono valido (es. 333 1234567).</span>
                </p>
              )}
            </div>

            <div>
              <label className="flex items-center justify-between text-sm font-medium text-foreground-muted mb-1.5">
                <span>Email</span>
                <span className="text-xs text-foreground-subtle font-normal">
                  Facoltativa
                </span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-foreground-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Es. mario.rossi@email.it"
                  className="input pl-10 min-h-12 text-base"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between text-sm font-medium text-foreground-muted mb-1.5">
                <span>Note o Richieste</span>
                <span className="text-xs text-foreground-subtle font-normal">
                  Facoltativo
                </span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Eventuali annotazioni per la reception..."
                className="input p-3 text-base resize-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={bookMutation.isPending}
                style={{ backgroundColor: accent, color: accentFg }}
                className="w-full min-h-14 py-3.5 px-5 rounded-xl font-bold text-base tracking-wide shadow-sm hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {bookMutation.isPending
                    ? 'Salvataggio...'
                    : 'Conferma Prenotazione'}
                </span>
              </button>
              <p className="text-xs text-center text-foreground-subtle mt-3 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Prenotazione istantanea salvata sul registro palestra
              </p>
            </div>
          </form>
        )}
      </main>

      {/* Footer */}
      <footer className="mt-8 border-t border-surface-border py-6 px-4 lg:px-6 text-center text-xs text-foreground-subtle max-w-2xl lg:max-w-3xl mx-auto w-full space-y-2.5">
        <p className="font-semibold text-foreground-muted text-sm">
          {gym?.name ?? 'GymFlow'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="text-foreground-muted hover:text-foreground underline underline-offset-4 cursor-pointer"
          >
            Termini di Servizio
          </button>
          <span aria-hidden="true" className="text-surface-border">
            •
          </span>
          <button
            type="button"
            onClick={() => setLegalModal('gdpr')}
            className="text-foreground-muted hover:text-foreground underline underline-offset-4 cursor-pointer"
          >
            Informativa Privacy &amp; GDPR
          </button>
        </div>
        {gym?.gdprDpoEmail && (
          <p className="text-[11px] text-foreground-subtle">
            Contatto Privacy: {gym.gdprDpoEmail}
          </p>
        )}
        <p className="text-xs text-foreground-subtle">
          Powered by GymFlow System • Prenotazioni Aperte al Pubblico
        </p>
      </footer>

      {/* Digital Ticket Success Modal */}
      <Dialog
        open={Boolean(ticket)}
        onOpenChange={(open) => {
          if (!open) {
            setTicket(null);
            setSelectedSlot('');
          }
        }}
      >
        <DialogContent className="max-w-sm text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 mx-auto flex items-center justify-center">
            <BadgeCheck className="w-8 h-8" />
          </div>

          <DialogHeader>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Prenotazione Confermata
            </p>
            <DialogTitle className="text-xl font-bold text-center">
              Ti aspettiamo in palestra!
            </DialogTitle>
          </DialogHeader>

          <p className="text-sm text-foreground-muted">
            La tua presenza è stata registrata con successo.
          </p>

          {ticket && (
            <>
              <div className="rounded-lg bg-background border border-surface-border p-4 text-left space-y-2.5 font-mono text-xs sm:text-sm">
                <div className="flex justify-between items-center border-b border-surface-border pb-2 gap-2">
                  <span className="text-foreground-subtle text-xs">CLIENTE</span>
                  <span className="font-semibold text-foreground font-sans text-sm text-right">
                    {ticket.fullName}
                  </span>
                </div>
                <div className="flex justify-between items-center border-b border-surface-border pb-2 gap-2">
                  <span className="text-foreground-subtle text-xs">DATA</span>
                  <span
                    className="font-semibold text-sm text-right"
                    style={{ color: accent }}
                  >
                    {formatDisplayDate(ticket.date)}
                  </span>
                </div>
                <div className="flex justify-between items-center border-b border-surface-border pb-2 gap-2">
                  <span className="text-foreground-subtle text-xs">ORARIO</span>
                  <span className="font-semibold text-foreground text-sm text-right">
                    {ticket.slot} - {getNextHour(ticket.slot)}
                  </span>
                </div>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-foreground-subtle text-xs">TELEFONO</span>
                  <span className="font-semibold text-foreground-muted text-sm text-right">
                    {ticket.phone}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <a
                  href={buildGoogleCalendarUrl(
                    gym?.name ?? 'Palestra',
                    ticket.date,
                    ticket.slot,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-11 py-2.5 px-3 rounded-lg bg-background border border-surface-border hover:bg-surface-hover text-foreground text-sm font-medium flex items-center justify-center gap-2"
                >
                  <CalendarPlus className="w-4 h-4" style={{ color: accent }} />
                  <span>Aggiungi a Google Calendar</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setTicket(null);
                    setSelectedSlot('');
                  }}
                  style={{ backgroundColor: accent, color: accentFg }}
                  className="w-full min-h-11 py-2.5 px-3 rounded-lg font-semibold text-sm"
                >
                  Effettua un&apos;altra prenotazione
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Legal Modal (Terms & GDPR) */}
      <Dialog
        open={Boolean(legalModal)}
        onOpenChange={(open) => !open && setLegalModal(null)}
      >
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Scale className="w-4 h-4" style={{ color: accent }} />
              {legalModal === 'terms'
                ? 'Termini di Servizio'
                : 'Informativa Privacy & GDPR'}
            </DialogTitle>
          </DialogHeader>

          <div className="overflow-y-auto text-xs leading-relaxed text-foreground-muted whitespace-pre-wrap break-words py-2">
            {legalModal === 'terms'
              ? gym?.gdprTermsText ||
                'Nessun termine di servizio configurato dalla struttura.'
              : gym?.gdprPrivacyPolicy ||
                'Nessuna informativa privacy configurata dalla struttura.'}
          </div>

          <div className="pt-3 border-t border-surface-border flex items-center justify-between gap-3">
            <span className="text-[11px] text-foreground-subtle truncate">
              {gym?.gdprDpoEmail ? `DPO: ${gym.gdprDpoEmail}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              style={{ backgroundColor: accent, color: accentFg }}
              className="px-4 py-2 rounded-lg text-xs font-semibold shrink-0"
            >
              Chiudi
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
