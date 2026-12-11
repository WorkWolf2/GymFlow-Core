import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@core/auth/AuthContext';
import { useRealtime } from '@core/ws/useRealtime';
import type { RealtimeEvent } from '@core/ws/StompClient';
import { ApiError } from '@core/api/httpClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import {
  bookingsApi,
  type ClientSearchHit,
  type ReservationItem,
} from './api';
import { ClientAutocomplete } from './ClientAutocomplete';

const TIME_SLOTS = [
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
] as const;

const DAY_NAMES_SHORT = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'] as const;
const DAY_NAMES = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
] as const;

type TrafficLevel = 'EMPTY' | 'LOW' | 'MEDIUM' | 'HIGH';
type ViewMode = 'week' | 'day';

function getMonday(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatDateIso(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getNextHour(slot: string): string {
  const h = Number.parseInt(slot.split(':')[0] ?? '0', 10);
  return `${String(h + 1).padStart(2, '0')}:00`;
}

function getTrafficStyle(count: number) {
  if (count === 0) {
    return {
      level: 'EMPTY' as TrafficLevel,
      eventBg: '',
      eventBorder: '',
      leftBar: '',
      badgeClass: 'bg-surface-elevated text-txt-muted',
      pillColor: 'bg-txt-muted',
      bannerClass: 'bg-surface border-surface-border text-txt-secondary',
      iconClass: 'bg-surface-elevated text-txt-muted',
      statusTitle: 'Fascia Libera',
      desc: 'Nessun cliente attualmente prenotato in questa fascia oraria.',
    };
  }
  if (count < 12) {
    return {
      level: 'LOW' as TrafficLevel,
      eventBg: 'bg-emerald-500/[0.10] hover:bg-emerald-500/[0.16]',
      eventBorder: 'border-emerald-500/25',
      leftBar: 'bg-emerald-400',
      badgeClass: 'bg-emerald-500/20 text-emerald-400',
      pillColor: 'bg-emerald-400',
      bannerClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
      iconClass: 'bg-emerald-500/20 text-emerald-400',
      statusTitle: 'Affluenza Regolare',
      desc: `Ci sono ${count} persone prenotate. Ampia disponibilità.`,
    };
  }
  if (count <= 16) {
    return {
      level: 'MEDIUM' as TrafficLevel,
      eventBg: 'bg-amber-500/[0.14] hover:bg-amber-500/[0.22]',
      eventBorder: 'border-amber-500/35',
      leftBar: 'bg-amber-400',
      badgeClass: 'bg-amber-400/25 text-amber-300',
      pillColor: 'bg-amber-400',
      bannerClass: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
      iconClass: 'bg-amber-500/20 text-amber-300',
      statusTitle: 'Fascia Gialla - Affluenza Sostenuta',
      desc: `Attenzione: ci sono ${count} persone prenotate (soglia 12-16).`,
    };
  }
  return {
    level: 'HIGH' as TrafficLevel,
    eventBg: 'bg-red-500/[0.16] hover:bg-red-500/[0.24]',
    eventBorder: 'border-red-500/45',
    leftBar: 'bg-red-500',
    badgeClass: 'bg-red-500/25 text-red-300',
    pillColor: 'bg-red-500',
    bannerClass: 'bg-red-500/20 border-red-500/45 text-red-300',
    iconClass: 'bg-red-500/25 text-red-300',
    statusTitle: 'Fascia Rossa - Picco Capienza',
    desc: `Allerta: ${count} persone prenotate (superata la capienza di 16 persone)!`,
  };
}

export function ReservationsPage() {
  const { user, hasPermission } = useAuth();
  const qc = useQueryClient();
  const canEdit =
    hasPermission('ROLE_ADMIN') ||
    hasPermission('USER_WRITE') ||
    hasPermission('ACCESS_READ');

  const [currentMonday, setCurrentMonday] = useState<Date>(() => getMonday(new Date()));
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(() => {
    const day = new Date().getDay();
    return day === 0 ? 6 : day - 1;
  });
  const [gridSearch, setGridSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<TrafficLevel | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Update live current-time indicator every minute
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Slot detail modal state
  const [activeSlot, setActiveSlot] = useState<{
    date: string;
    timeSlot: string;
    dayName: string;
  } | null>(null);
  const [slotClient, setSlotClient] = useState<ClientSearchHit | null>(null);
  const [slotNotes, setSlotNotes] = useState('');
  const [slotBookedFilter, setSlotBookedFilter] = useState('');

  // General new booking modal state
  const [generalModalOpen, setGeneralModalOpen] = useState(false);
  const [genClient, setGenClient] = useState<ClientSearchHit | null>(null);
  const [genDate, setGenDate] = useState(() => formatDateIso(new Date()));
  const [genSlot, setGenSlot] = useState<string>('09:00');
  const [genNotes, setGenNotes] = useState('');

  // Confirm delete reservation
  const [deleteTarget, setDeleteTarget] = useState<ReservationItem | null>(null);

  const mondayIso = formatDateIso(currentMonday);
  const todayIso = formatDateIso(now);
  const currentHourStr = `${String(now.getHours()).padStart(2, '0')}:00`;
  const currentMinutePercent = Math.round((now.getMinutes() / 60) * 100);

  useRealtime('/topic/realtime', (ev: RealtimeEvent) => {
    if (ev.entity?.toUpperCase() === 'RESERVATION') {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    }
  });

  const weekQuery = useQuery({
    queryKey: ['reservations', 'week', mondayIso],
    queryFn: () => bookingsApi.getWeek(mondayIso),
  });

  const slotQuery = useQuery({
    queryKey: ['reservations', 'slot', activeSlot?.date, activeSlot?.timeSlot],
    queryFn: () => bookingsApi.getSlot(activeSlot!.date, activeSlot!.timeSlot),
    enabled: Boolean(activeSlot),
  });

  const createMutation = useMutation({
    mutationFn: bookingsApi.createReservation,
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Prenotazione confermata!');
      if (
        activeSlot &&
        activeSlot.date === vars.reservationDate &&
        activeSlot.timeSlot === vars.timeSlot
      ) {
        setSlotClient(null);
        setSlotNotes('');
      } else {
        setGeneralModalOpen(false);
        setGenClient(null);
        setGenNotes('');
      }
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Impossibile completare la prenotazione.';
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: bookingsApi.deleteReservation,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Prenotazione rimossa.');
      setDeleteTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Errore durante la rimozione.',
      );
    },
  });

  const dayDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(currentMonday);
      d.setDate(currentMonday.getDate() + i);
      return d;
    });
  }, [currentMonday]);

  const calendarTitle = useMemo(() => {
    const start = weekQuery.data?.startDate
      ? new Date(`${weekQuery.data.startDate}T00:00:00`)
      : currentMonday;
    const end = weekQuery.data?.endDate
      ? new Date(`${weekQuery.data.endDate}T00:00:00`)
      : dayDates[6] ?? currentMonday;

    const startMonth = start.toLocaleDateString('it-IT', { month: 'long' });
    const endMonth = end.toLocaleDateString('it-IT', { month: 'long' });
    const year = end.getFullYear();

    const monthHeading =
      startMonth === endMonth
        ? `${startMonth} ${year}`
        : `${startMonth} – ${endMonth} ${year}`;

    const rangeSubtitle = `${start.toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'short',
    })} – ${end.toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'short',
    })}`;

    return { monthHeading, rangeSubtitle };
  }, [weekQuery.data, currentMonday, dayDates]);

  const weekStats = useMemo(() => {
    const counts = weekQuery.data?.counts ?? {};
    const perDay: Record<string, number> = {};
    let peak = 0;
    let todayTotal = 0;

    for (const d of dayDates) {
      const iso = formatDateIso(d);
      let daySum = 0;
      for (const slot of TIME_SLOTS) {
        const c = counts[`${iso}_${slot}`] ?? 0;
        daySum += c;
        if (c > peak) peak = c;
      }
      perDay[iso] = daySum;
      if (iso === todayIso) todayTotal = daySum;
    }

    return {
      perDay,
      peak,
      todayTotal,
      totalWeek: weekQuery.data?.totalReservations ?? 0,
    };
  }, [weekQuery.data, dayDates, todayIso]);

  const slotReservations = useMemo(() => slotQuery.data ?? [], [slotQuery.data]);

  const filteredSlotReservations = useMemo(() => {
    const q = slotBookedFilter.trim().toLowerCase();
    if (!q) return slotReservations;
    return slotReservations.filter((r) => {
      const hay = `${r.userFullName} ${r.clientCode ?? ''} ${r.userPhone ?? ''} ${r.notes ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [slotReservations, slotBookedFilter]);

  function openSlotModal(date: string, timeSlot: string, dayName: string) {
    setActiveSlot({ date, timeSlot, dayName });
    setSlotClient(null);
    setSlotNotes('');
    setSlotBookedFilter('');
  }

  function handleShiftWeek(deltaDays: number) {
    setCurrentMonday((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() + deltaDays);
      return next;
    });
  }

  function handleJumpDate(iso: string) {
    if (!iso) return;
    const picked = new Date(`${iso}T00:00:00`);
    setCurrentMonday(getMonday(picked));
    const day = picked.getDay();
    setSelectedDayIndex(day === 0 ? 6 : day - 1);
  }

  function handleSlotAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSlot || !slotClient) {
      toast.warning('Seleziona un cliente dalla lista.');
      return;
    }
    createMutation.mutate({
      userId: slotClient.id,
      reservationDate: activeSlot.date,
      timeSlot: activeSlot.timeSlot,
      notes: slotNotes.trim() || undefined,
    });
  }

  function handleGeneralSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!genClient || !genDate || !genSlot) {
      toast.warning('Compila tutti i campi obbligatori.');
      return;
    }
    createMutation.mutate({
      userId: genClient.id,
      reservationDate: genDate,
      timeSlot: genSlot,
      notes: genNotes.trim() || undefined,
    });
  }

  const normalizedGridSearch = gridSearch.trim().toLowerCase();
  const visibleDays =
    viewMode === 'week'
      ? dayDates.map((d, idx) => ({ date: d, idx }))
      : [{ date: dayDates[selectedDayIndex] ?? dayDates[0]!, idx: selectedDayIndex }];

  const activeSlotStyle = getTrafficStyle(slotReservations.length);
  const activeSlotFormattedDate = activeSlot
    ? new Date(`${activeSlot.date}T00:00:00`).toLocaleDateString('it-IT', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  return (
    <div className="app-page max-w-full pb-6 select-none">
      {/* ========================================== */}
      {/* UNIFIED CALENDAR WORKSPACE SHELL           */}
      {/* ========================================== */}
      <div className="card overflow-hidden border border-surface-border bg-surface shadow-card flex flex-col">
        {/* Top Calendar Toolbar */}
        <div className="px-4 py-3.5 border-b border-surface-border flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-surface">
          {/* Left: Today + Prev/Next + Month Heading */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-surface-border bg-surface-elevated p-0.5">
              <button
                type="button"
                onClick={() => {
                  const current = new Date();
                  setCurrentMonday(getMonday(current));
                  const day = current.getDay();
                  setSelectedDayIndex(day === 0 ? 6 : day - 1);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-md hover:bg-surface text-txt-primary transition-colors"
              >
                Oggi
              </button>
              <div className="w-px h-4 bg-surface-border mx-0.5" />
              <button
                type="button"
                onClick={() => handleShiftWeek(-7)}
                className="p-1.5 rounded-md hover:bg-surface text-txt-muted hover:text-txt-primary transition-colors"
                title="Settimana precedente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleShiftWeek(7)}
                className="p-1.5 rounded-md hover:bg-surface text-txt-muted hover:text-txt-primary transition-colors"
                title="Settimana successiva"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-txt-primary tracking-tight capitalize leading-tight">
                {calendarTitle.monthHeading}
              </h1>
              <p className="text-[11px] font-medium text-txt-muted">
                Settimana {calendarTitle.rangeSubtitle} ·{' '}
                <span className="text-brand-400 font-semibold">
                  {weekStats.totalWeek} prenotazioni
                </span>
              </p>
            </div>
          </div>

          {/* Right: Search, View Switch, Date Jump, Public Link, New Booking */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Quick client search in calendar */}
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-txt-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={gridSearch}
                onChange={(e) => setGridSearch(e.target.value)}
                placeholder="Cerca cliente..."
                className="input pl-8 pr-7 py-1.5 text-xs w-full rounded-lg"
              />
              {gridSearch && (
                <button
                  type="button"
                  onClick={() => setGridSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-txt-muted hover:text-txt-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Week / Day Switch */}
            <div className="inline-flex items-center rounded-lg bg-surface-elevated p-0.5 border border-surface-border">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'week'
                    ? 'bg-surface text-txt-primary shadow-sm'
                    : 'text-txt-muted hover:text-txt-primary'
                }`}
              >
                Settimana
              </button>
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'day'
                    ? 'bg-surface text-txt-primary shadow-sm'
                    : 'text-txt-muted hover:text-txt-primary'
                }`}
              >
                Giorno
              </button>
            </div>

            <input
              type="date"
              value={mondayIso}
              onChange={(e) => handleJumpDate(e.target.value)}
              className="input py-1.5 px-2.5 text-xs w-auto font-mono rounded-lg cursor-pointer"
              title="Vai a una data specifica"
            />

            {user?.gymSlug && (
              <a
                href={`/prenota/${user.gymSlug}`}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost border border-surface-border text-xs px-2.5 py-1.5 rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pubblica</span>
              </a>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setGenClient(null);
                  setGenDate(todayIso);
                  setGenSlot('09:00');
                  setGenNotes('');
                  setGeneralModalOpen(true);
                }}
                className="btn-primary text-xs px-3 py-1.5 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                <span>Nuova</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-toolbar: Traffic Filter Pills & Compact Stats */}
        <div className="px-4 py-2 border-b border-surface-border bg-surface-elevated/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-txt-muted font-semibold uppercase tracking-wider text-[10px] mr-1">
              Affluenza:
            </span>
            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'LOW' ? null : 'LOW'))}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition-colors ${
                levelFilter === 'LOW'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-semibold'
                  : 'border-transparent hover:bg-surface-elevated text-txt-secondary'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Regolare (0–11)
            </button>
            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'MEDIUM' ? null : 'MEDIUM'))}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition-colors ${
                levelFilter === 'MEDIUM'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-semibold'
                  : 'border-transparent hover:bg-surface-elevated text-txt-secondary'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Sostenuta (12–16)
            </button>
            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'HIGH' ? null : 'HIGH'))}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition-colors ${
                levelFilter === 'HIGH'
                  ? 'bg-red-500/20 border-red-400 text-red-300 font-semibold'
                  : 'border-transparent hover:bg-surface-elevated text-txt-secondary'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-red-500" />
              Picco (16+)
            </button>
            {levelFilter && (
              <button
                type="button"
                onClick={() => setLevelFilter(null)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-txt-muted hover:text-txt-primary"
              >
                <X className="w-3 h-3" />
                Tutti
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-txt-muted">
            <span>
              Oggi:{' '}
              <strong className="text-txt-primary font-mono">
                {weekStats.todayTotal}
              </strong>
            </span>
            <span>
              Picco slot:{' '}
              <strong className="text-txt-primary font-mono">
                {weekStats.peak}
              </strong>
            </span>
          </div>
        </div>

        {/* Day Selector Strip (Day View Only) */}
        {viewMode === 'day' && (
          <div className="px-4 py-2 border-b border-surface-border bg-surface flex flex-wrap gap-1.5">
            {dayDates.map((d, idx) => {
              const iso = formatDateIso(d);
              const isSelected = idx === selectedDayIndex;
              const isToday = iso === todayIso;
              const dayCount = weekStats.perDay[iso] ?? 0;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-brand-500/15 border-brand-400 text-brand-400'
                      : 'border-surface-border bg-surface-elevated/40 text-txt-secondary hover:text-txt-primary'
                  }`}
                >
                  <span>
                    {DAY_NAMES_SHORT[idx]} {d.getDate()}
                    {isToday ? ' · Oggi' : ''}
                  </span>
                  <span className="text-[10px] font-mono opacity-75">
                    ({dayCount})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ========================================== */}
        {/* SEAMLESS CALENDAR TIME-GRID                */}
        {/* ========================================== */}
        <div className="overflow-x-auto max-h-[calc(100vh-250px)] overflow-y-auto relative">
          <div className={viewMode === 'week' ? 'min-w-[980px]' : 'min-w-[340px]'}>
            {/* Sticky Day Column Headers */}
            <div
              className="sticky top-0 z-30 grid border-b border-surface-border bg-surface/95 backdrop-blur-sm"
              style={{
                gridTemplateColumns: `68px repeat(${visibleDays.length}, minmax(0, 1fr))`,
              }}
            >
              <div className="py-2.5 px-2 border-r border-surface-border flex flex-col items-center justify-center text-[10px] font-mono text-txt-muted">
                <Clock className="w-3.5 h-3.5 mb-0.5 opacity-70" />
                ORA
              </div>

              {visibleDays.map(({ date, idx }) => {
                const iso = formatDateIso(date);
                const isToday = iso === todayIso;
                const dayCount = weekStats.perDay[iso] ?? 0;
                return (
                  <div
                    key={iso}
                    className={`py-2 px-3 border-r last:border-r-0 border-surface-border flex items-center justify-between ${
                      isToday ? 'bg-brand-500/[0.06]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isToday ? 'text-brand-400' : 'text-txt-muted'
                        }`}
                      >
                        {DAY_NAMES_SHORT[idx]}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold ${
                          isToday
                            ? 'bg-brand-500 text-white shadow-sm'
                            : 'text-txt-primary'
                        }`}
                      >
                        {date.getDate()}
                      </span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                        dayCount > 0
                          ? 'bg-surface-elevated text-txt-secondary'
                          : 'text-txt-muted/50'
                      }`}
                      title="Totale prenotazioni del giorno"
                    >
                      {dayCount}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Body Rows */}
            {weekQuery.isLoading ? (
              <div className="p-16 text-center text-txt-muted">
                <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-brand-400" />
                <p className="text-xs">Caricamento calendario...</p>
              </div>
            ) : (
              TIME_SLOTS.map((slot) => {
                const nextH = getNextHour(slot);
                const isCurrentHour = slot === currentHourStr;

                return (
                  <div
                    key={slot}
                    className="grid border-b last:border-b-0 border-surface-border/70 min-h-[82px]"
                    style={{
                      gridTemplateColumns: `68px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {/* Time Gutter Cell */}
                    <div className="border-r border-surface-border px-2 pt-1.5 flex flex-col items-end justify-start bg-surface-elevated/20">
                      <span
                        className={`font-mono text-[11px] font-bold leading-none ${
                          isCurrentHour ? 'text-brand-400' : 'text-txt-muted'
                        }`}
                      >
                        {slot}
                      </span>
                      <span className="font-mono text-[9px] text-txt-muted/60 mt-0.5">
                        {nextH}
                      </span>
                    </div>

                    {/* Day Cells */}
                    {visibleDays.map(({ date, idx }) => {
                      const iso = formatDateIso(date);
                      const isToday = iso === todayIso;
                      const key = `${iso}_${slot}`;
                      const slotList = weekQuery.data?.slots?.[key] ?? [];
                      const count = weekQuery.data?.counts?.[key] ?? slotList.length;
                      const style = getTrafficStyle(count);

                      const matchesSearch =
                        !normalizedGridSearch ||
                        slotList.some((r) =>
                          `${r.userFullName} ${r.clientCode ?? ''}`
                            .toLowerCase()
                            .includes(normalizedGridSearch),
                        );

                      const matchesLevel =
                        !levelFilter || style.level === levelFilter;

                      const dimmed =
                        (normalizedGridSearch && !matchesSearch) ||
                        (levelFilter && !matchesLevel);

                      const previewList = slotList.slice(0, 2);
                      const extraCount = slotList.length - 2;

                      return (
                        <div
                          key={key}
                          onClick={() =>
                            openSlotModal(iso, slot, DAY_NAMES[idx] ?? '')
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openSlotModal(iso, slot, DAY_NAMES[idx] ?? '');
                            }
                          }}
                          className={`relative border-r last:border-r-0 border-surface-border/70 p-1 cursor-pointer transition-colors group ${
                            isToday ? 'bg-brand-500/[0.03]' : ''
                          } hover:bg-surface-elevated/45 ${
                            dimmed ? 'opacity-25' : 'opacity-100'
                          } ${
                            normalizedGridSearch && matchesSearch && count > 0
                              ? 'ring-2 ring-inset ring-brand-400'
                              : ''
                          }`}
                        >
                          {/* Live Current-Time Line on Today's active hour */}
                          {isToday && isCurrentHour && (
                            <div
                              className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                              style={{ top: `${currentMinutePercent}%` }}
                            >
                              <span className="w-2 h-2 rounded-full bg-red-500 -ml-1 shadow-sm" />
                              <div className="flex-1 h-[1.5px] bg-red-500/90" />
                            </div>
                          )}

                          {count > 0 ? (
                            <div
                              className={`h-full w-full rounded-lg border overflow-hidden flex flex-col pl-2 pr-1.5 py-1 relative transition-colors ${style.eventBg} ${style.eventBorder}`}
                            >
                              {/* Left 3px Calendar Event Accent Bar */}
                              <div
                                className={`absolute left-0 top-0 bottom-0 w-[3px] ${style.leftBar}`}
                              />

                              {/* Event Header: Time + Count */}
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-[10px] font-mono font-semibold text-txt-muted">
                                  {slot}–{nextH}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${style.badgeClass}`}
                                >
                                  {count}
                                  {style.level === 'HIGH' ? ' PICCO' : ''}
                                </span>
                              </div>

                              {/* Attendee Compact Rows */}
                              <div className="space-y-0.5 overflow-hidden">
                                {previewList.map((c) => (
                                  <div
                                    key={c.id}
                                    className="text-[11px] leading-tight flex items-center justify-between gap-1 truncate"
                                  >
                                    <span className="truncate font-medium text-txt-primary">
                                      {c.userFullName}
                                    </span>
                                    {c.isGuest ? (
                                      <span className="text-[9px] font-bold text-amber-400 shrink-0">
                                        Ospite
                                      </span>
                                    ) : c.clientCode ? (
                                      <span className="font-mono text-[9px] text-txt-muted shrink-0">
                                        #{c.clientCode}
                                      </span>
                                    ) : null}
                                  </div>
                                ))}
                                {extraCount > 0 && (
                                  <div className="text-[10px] font-semibold text-brand-400">
                                    +{extraCount} altri
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="h-full w-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-txt-muted bg-surface-elevated px-2 py-0.5 rounded-md border border-surface-border">
                                <Plus className="w-3 h-3" />
                                Aggiungi
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ========================================== */}
      {/* MODAL 1: Slot Details & Client Management  */}
      {/* ========================================== */}
      <Dialog
        open={Boolean(activeSlot)}
        onOpenChange={(open) => !open && setActiveSlot(null)}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col overflow-hidden p-0">
          <DialogHeader className="px-6 py-4 border-b border-surface-border bg-surface">
            <div className="flex items-center gap-3">
              <div
                className={`w-3.5 h-3.5 rounded-full shrink-0 ${activeSlotStyle.pillColor}`}
              />
              <div>
                <DialogTitle className="text-base font-extrabold">
                  {activeSlot
                    ? `Fascia Oraria ${activeSlot.timeSlot} - ${getNextHour(activeSlot.timeSlot)}`
                    : 'Fascia Oraria'}
                </DialogTitle>
                <p className="text-xs text-txt-muted font-medium mt-0.5">
                  {activeSlot
                    ? `${activeSlot.dayName}, ${activeSlotFormattedDate}`
                    : ''}
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 overflow-y-auto space-y-4 flex-1">
            {/* Traffic Status Banner */}
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${activeSlotStyle.bannerClass}`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${activeSlotStyle.iconClass}`}
                >
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-xs">{activeSlotStyle.statusTitle}</h3>
                  <p className="text-[11px] opacity-90 mt-0.5">{activeSlotStyle.desc}</p>
                </div>
              </div>
              <span
                className={`px-3 py-1 text-xs font-bold rounded-lg shrink-0 ${activeSlotStyle.badgeClass}`}
              >
                {slotReservations.length} Persone
              </span>
            </div>

            {/* Add Client to Slot */}
            {canEdit && (
              <div className="card p-4 bg-surface border border-surface-border rounded-xl">
                <h3 className="text-xs font-bold text-txt-primary flex items-center gap-1.5 mb-3">
                  <UserPlus className="w-4 h-4 text-brand-400" />
                  Aggiungi Cliente a Questa Fascia
                </h3>

                <form onSubmit={handleSlotAddSubmit} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-txt-muted mb-1">
                      Cerca Cliente
                    </label>
                    <ClientAutocomplete
                      selected={slotClient}
                      onSelect={setSlotClient}
                      placeholder="Digita cognome, nome o #ID cliente..."
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-txt-muted mb-1">
                      Note (Opzionali)
                    </label>
                    <input
                      type="text"
                      value={slotNotes}
                      onChange={(e) => setSlotNotes(e.target.value)}
                      placeholder="Es. Personal Trainer, Recupero lezione, ecc."
                      className="input text-xs rounded-lg py-2 w-full"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="btn-primary w-full py-2 text-xs font-bold rounded-lg"
                  >
                    <Plus className="w-4 h-4" />
                    {createMutation.isPending
                      ? 'Salvataggio...'
                      : 'Inserisci Prenotazione'}
                  </button>
                </form>
              </div>
            )}

            {/* Booked Clients List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-txt-primary flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-brand-400" />
                  Clienti Prenotati ({slotReservations.length})
                </h3>
                <input
                  type="text"
                  value={slotBookedFilter}
                  onChange={(e) => setSlotBookedFilter(e.target.value)}
                  placeholder="Filtra prenotati..."
                  className="input py-1 px-2.5 text-[11px] w-44 rounded-lg"
                />
              </div>

              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {slotQuery.isLoading ? (
                  <div className="p-6 text-center text-txt-muted text-xs">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-brand-400" />
                    Caricamento clienti prenotati...
                  </div>
                ) : filteredSlotReservations.length === 0 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed border-surface-border text-txt-muted text-xs bg-surface/40">
                    <UserCheck className="w-5 h-5 mx-auto mb-1.5 opacity-50" />
                    {slotReservations.length === 0
                      ? 'Nessun cliente prenotato per questa fascia.'
                      : 'Nessun risultato corrisponde alla ricerca.'}
                  </div>
                ) : (
                  filteredSlotReservations.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-surface border border-surface-border hover:border-brand-500/40 transition-all"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {r.isGuest && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase">
                              Ospite Esterno
                            </span>
                          )}
                          {r.clientCode && (
                            <span className="px-1.5 py-0.5 rounded bg-surface-elevated text-txt-secondary font-mono font-extrabold text-[11px]">
                              #{r.clientCode}
                            </span>
                          )}
                          {r.userId ? (
                            <Link
                              to={`/clients/${r.userId}`}
                              className="text-xs font-bold text-txt-primary hover:text-brand-400 truncate transition-colors"
                            >
                              {r.userFullName}
                            </Link>
                          ) : (
                            <span className="text-xs font-bold text-txt-primary truncate">
                              {r.userFullName}
                            </span>
                          )}
                          {r.userPhone && (
                            <a
                              href={`tel:${r.userPhone}`}
                              className="text-brand-400 hover:underline font-mono text-xs inline-flex items-center gap-1 bg-surface-elevated px-2 py-0.5 rounded-md"
                            >
                              <Phone className="w-3 h-3" />
                              {r.userPhone}
                            </a>
                          )}
                        </div>
                        {r.notes && (
                          <p className="text-xs text-brand-400 font-medium mt-1 flex items-center gap-1">
                            <Info className="w-3 h-3 shrink-0" />
                            {r.notes}
                          </p>
                        )}
                      </div>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="p-1.5 rounded-lg text-txt-muted hover:text-red-400 hover:bg-red-500/10 ml-2 shrink-0 transition-colors"
                          title="Cancella prenotazione"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ========================================== */}
      {/* MODAL 2: General New Booking               */}
      {/* ========================================== */}
      <Dialog open={generalModalOpen} onOpenChange={setGeneralModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="w-5 h-5 text-brand-400" />
              Nuova Prenotazione
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleGeneralSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-txt-muted mb-1.5">
                Cliente
              </label>
              <ClientAutocomplete
                selected={genClient}
                onSelect={setGenClient}
                placeholder="Cerca per nome, cognome o #ID..."
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-txt-muted mb-1.5">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={genDate}
                  onChange={(e) => setGenDate(e.target.value)}
                  className="input text-sm rounded-lg w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-txt-muted mb-1.5">
                  Fascia Oraria
                </label>
                <select
                  required
                  value={genSlot}
                  onChange={(e) => setGenSlot(e.target.value)}
                  className="input text-sm rounded-lg font-mono font-medium w-full"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot} - {getNextHour(slot)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-txt-muted mb-1.5">
                Note (Opzionali)
              </label>
              <input
                type="text"
                value={genNotes}
                onChange={(e) => setGenNotes(e.target.value)}
                placeholder="Es. Recupero, PT, ecc."
                className="input text-sm rounded-lg w-full"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-surface-border">
              <button
                type="button"
                onClick={() => setGeneralModalOpen(false)}
                className="btn-ghost text-sm rounded-lg"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-primary text-sm rounded-lg"
              >
                <CalendarDays className="w-4 h-4" />
                {createMutation.isPending
                  ? 'Salvataggio...'
                  : 'Conferma Prenotazione'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Reservation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Rimuovere prenotazione?"
        description={`Vuoi rimuovere la prenotazione di "${deleteTarget?.userFullName ?? ''}"?`}
        confirmLabel="Sì, rimuovi"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget.id);
          }
        }}
      />
    </div>
  );
}
