import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Info,
  Loader2,
  Phone,
  Plus,
  Search,
  Sparkles,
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

const SLOT_CAPACITY = 16;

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
      progressColor: 'bg-white/10',
      badgeClass: 'bg-surface-hover text-foreground-muted',
      dotStyle: 'bg-foreground-subtle',
      pillColor: 'bg-foreground-subtle',
      bannerClass: 'bg-surface border-surface-border text-foreground-muted',
      iconClass: 'bg-surface-hover text-foreground-subtle',
      statusTitle: 'Fascia Libera',
      desc: 'Nessun cliente attualmente prenotato in questa fascia oraria.',
    };
  }
  if (count < 12) {
    return {
      level: 'LOW' as TrafficLevel,
      eventBg:
        'bg-gradient-to-br from-emerald-500/[0.13] to-emerald-500/[0.04] hover:from-emerald-500/[0.20] hover:to-emerald-500/[0.08]',
      eventBorder: 'border-emerald-500/30 hover:border-emerald-400/50',
      leftBar: 'bg-emerald-400',
      progressColor: 'bg-emerald-400',
      badgeClass: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
      dotStyle: 'glow-dot-success',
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
      eventBg:
        'bg-gradient-to-br from-amber-500/[0.17] to-amber-500/[0.05] hover:from-amber-500/[0.24] hover:to-amber-500/[0.10]',
      eventBorder: 'border-amber-500/40 hover:border-amber-400/60',
      leftBar: 'bg-amber-400',
      progressColor: 'bg-amber-400',
      badgeClass: 'bg-amber-400/25 text-amber-300 border border-amber-400/40',
      dotStyle: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
      pillColor: 'bg-amber-400',
      bannerClass: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
      iconClass: 'bg-amber-500/20 text-amber-300',
      statusTitle: 'Fascia Gialla - Affluenza Sostenuta',
      desc: `Attenzione: ci sono ${count} persone prenotate (soglia 12-16).`,
    };
  }
  return {
    level: 'HIGH' as TrafficLevel,
    eventBg:
      'bg-gradient-to-br from-red-500/[0.22] to-red-500/[0.06] hover:from-red-500/[0.28] hover:to-red-500/[0.12]',
    eventBorder: 'border-red-500/50 hover:border-red-400/70',
    leftBar: 'bg-red-500',
    progressColor: 'bg-red-500',
    badgeClass: 'bg-red-500/25 text-red-300 border border-red-500/45',
    dotStyle: 'glow-dot-danger',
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
  const [onlyBooked, setOnlyBooked] = useState(false);
  const [now, setNow] = useState(() => new Date());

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
    let peakSlot: { date: string; timeSlot: string; dayName: string } | null = null;
    let todayTotal = 0;
    let activeSlotsCount = 0;

    for (let idx = 0; idx < dayDates.length; idx += 1) {
      const d = dayDates[idx]!;
      const iso = formatDateIso(d);
      let daySum = 0;
      for (const slot of TIME_SLOTS) {
        const c = counts[`${iso}_${slot}`] ?? 0;
        daySum += c;
        if (c > 0) activeSlotsCount += 1;
        if (c > peak) {
          peak = c;
          peakSlot = {
            date: iso,
            timeSlot: slot,
            dayName: DAY_NAMES[idx] ?? '',
          };
        }
      }
      perDay[iso] = daySum;
      if (iso === todayIso) todayTotal = daySum;
    }

    const liveSlotCount = counts[`${todayIso}_${currentHourStr}`] ?? 0;
    const avgPerSlot =
      activeSlotsCount > 0
        ? Math.round(((weekQuery.data?.totalReservations ?? 0) / activeSlotsCount) * 10) / 10
        : 0;

    return {
      perDay,
      peak,
      peakSlot,
      todayTotal,
      liveSlotCount,
      avgPerSlot,
      totalWeek: weekQuery.data?.totalReservations ?? 0,
    };
  }, [weekQuery.data, dayDates, todayIso, currentHourStr]);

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
  const visibleDays = useMemo(
    () =>
      viewMode === 'week'
        ? dayDates.map((d, idx) => ({ date: d, idx }))
        : [{ date: dayDates[selectedDayIndex] ?? dayDates[0]!, idx: selectedDayIndex }],
    [viewMode, dayDates, selectedDayIndex],
  );

  const visibleTimeSlots = useMemo(() => {
    if (!onlyBooked) return TIME_SLOTS;
    const counts = weekQuery.data?.counts ?? {};
    const filtered = TIME_SLOTS.filter((slot) =>
      visibleDays.some(({ date }) => (counts[`${formatDateIso(date)}_${slot}`] ?? 0) > 0),
    );
    return filtered.length > 0 ? filtered : TIME_SLOTS;
  }, [onlyBooked, weekQuery.data, visibleDays]);

  const activeSlotStyle = getTrafficStyle(slotReservations.length);
  const activeSlotFormattedDate = activeSlot
    ? new Date(`${activeSlot.date}T00:00:00`).toLocaleDateString('it-IT', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  const isLiveSlotInGrid = (TIME_SLOTS as readonly string[]).includes(currentHourStr);

  return (
    <div className="app-page max-w-full pb-8 select-none">
      {/* ========================================== */}
      {/* HEADER + DYNAMIC KPI STRIP                 */}
      {/* ========================================== */}
      <div className="page-header">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="page-title">Calendario Prenotazioni</h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
              <span className="glow-dot-success" />
              Live
            </span>
          </div>
          <p className="page-subtitle">
            Pianificazione oraria settimanale, capienza sale e gestione rapida accessi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.gymSlug && (
            <a
              href={`/prenota/${user.gymSlug}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary min-h-9 px-3 py-1.5 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5 text-primary" />
              Pagina Pubblica
            </a>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setGenClient(null);
                setGenDate(todayIso);
                setGenSlot(isLiveSlotInGrid ? currentHourStr : '09:00');
                setGenNotes('');
                setGeneralModalOpen(true);
              }}
              className="btn-primary min-h-9 px-3.5 py-1.5 text-xs"
            >
              <Plus className="w-4 h-4" />
              Nuova Prenotazione
            </button>
          )}
        </div>
      </div>

      {/* 4 GymFlow KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-stat ambient-canvas">
          <div className="flex items-center justify-between">
            <span className="stat-label">Presenze Settimana</span>
            <CalendarDays className="w-4 h-4 text-primary" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="stat-value">{weekStats.totalWeek}</span>
            <span className="text-[11px] text-foreground-muted font-medium">
              Media {weekStats.avgPerSlot}/fascia
            </span>
          </div>
        </div>

        <div className="card-stat">
          <div className="flex items-center justify-between">
            <span className="stat-label">Oggi in Palestra</span>
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="stat-value">{weekStats.todayTotal}</span>
            <span className="text-[11px] text-emerald-400 font-semibold">
              {now.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (weekStats.peakSlot) {
              openSlotModal(
                weekStats.peakSlot.date,
                weekStats.peakSlot.timeSlot,
                weekStats.peakSlot.dayName,
              );
            }
          }}
          disabled={!weekStats.peakSlot}
          className="card-stat text-left hover:border-amber-500/40 disabled:opacity-60 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="stat-label">Picco Settimanale</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="stat-value">
              {weekStats.peak}
              <span className="text-sm font-normal text-foreground-subtle ml-1">
                /{SLOT_CAPACITY}
              </span>
            </span>
            <span className="text-[11px] text-amber-400 font-mono font-semibold truncate">
              {weekStats.peakSlot
                ? `${weekStats.peakSlot.dayName.slice(0, 3)} ${weekStats.peakSlot.timeSlot}`
                : '—'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isLiveSlotInGrid) {
              const dayIdx = now.getDay() === 0 ? 6 : now.getDay() - 1;
              openSlotModal(todayIso, currentHourStr, DAY_NAMES[dayIdx] ?? '');
            }
          }}
          disabled={!isLiveSlotInGrid}
          className="card-stat text-left hover:border-primary/40 disabled:opacity-60 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="stat-label">Fascia Attuale</span>
            <Activity className="w-4 h-4 text-primary" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="stat-value">
              {isLiveSlotInGrid ? weekStats.liveSlotCount : '—'}
            </span>
            <span className="text-[11px] text-primary font-mono font-semibold">
              {isLiveSlotInGrid ? `${currentHourStr}–${getNextHour(currentHourStr)}` : 'Chiuso'}
            </span>
          </div>
        </button>
      </div>

      {/* ========================================== */}
      {/* DYNAMIC CALENDAR SHELL                     */}
      {/* ========================================== */}
      <div className="card overflow-hidden flex flex-col">
        {/* Calendar Toolbar */}
        <div className="px-4 py-3 border-b border-surface-border flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-surface">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-surface-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => {
                  const current = new Date();
                  setCurrentMonday(getMonday(current));
                  const day = current.getDay();
                  setSelectedDayIndex(day === 0 ? 6 : day - 1);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-md hover:bg-surface-hover text-foreground transition-colors"
              >
                Oggi
              </button>
              <div className="w-px h-4 bg-surface-border mx-0.5" />
              <button
                type="button"
                onClick={() => handleShiftWeek(-7)}
                className="p-1.5 rounded-md hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors"
                title="Settimana precedente"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleShiftWeek(7)}
                className="p-1.5 rounded-md hover:bg-surface-hover text-foreground-muted hover:text-foreground transition-colors"
                title="Settimana successiva"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-foreground tracking-tight capitalize leading-tight">
                {calendarTitle.monthHeading}
              </h2>
              <p className="text-[11px] font-medium text-foreground-muted">
                {calendarTitle.rangeSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search client in calendar */}
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-foreground-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={gridSearch}
                onChange={(e) => setGridSearch(e.target.value)}
                placeholder="Cerca cliente nella griglia..."
                className="input min-h-9 pl-8 pr-7 py-1 text-xs w-full"
              />
              {gridSearch && (
                <button
                  type="button"
                  onClick={() => setGridSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Week / Day Toggle */}
            <div className="inline-flex items-center rounded-lg bg-background p-0.5 border border-surface-border">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'week'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-foreground-muted hover:text-foreground'
                }`}
              >
                Settimana
              </button>
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'day'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-foreground-muted hover:text-foreground'
                }`}
              >
                Giorno
              </button>
            </div>

            <input
              type="date"
              value={mondayIso}
              onChange={(e) => handleJumpDate(e.target.value)}
              className="input min-h-9 py-1 px-2.5 text-xs w-auto font-mono cursor-pointer"
              title="Vai a una data specifica"
            />
          </div>
        </div>

        {/* Interactive Filter Strip */}
        <div className="px-4 py-2 border-b border-surface-border bg-background/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-foreground-subtle font-semibold uppercase tracking-wider text-[10px] mr-1">
              Affluenza:
            </span>
            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'LOW' ? null : 'LOW'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-all ${
                levelFilter === 'LOW'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-semibold shadow-sm'
                  : 'border-transparent hover:bg-surface-hover text-foreground-muted'
              }`}
            >
              <span className="glow-dot-success" />
              Regolare (0–11)
            </button>
            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'MEDIUM' ? null : 'MEDIUM'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-all ${
                levelFilter === 'MEDIUM'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-semibold shadow-sm'
                  : 'border-transparent hover:bg-surface-hover text-foreground-muted'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
              Sostenuta (12–16)
            </button>
            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'HIGH' ? null : 'HIGH'))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition-all ${
                levelFilter === 'HIGH'
                  ? 'bg-red-500/20 border-red-400 text-red-300 font-semibold shadow-sm'
                  : 'border-transparent hover:bg-surface-hover text-foreground-muted'
              }`}
            >
              <span className="glow-dot-danger" />
              Picco (16+)
            </button>

            {levelFilter && (
              <button
                type="button"
                onClick={() => setLevelFilter(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-foreground-muted hover:text-foreground bg-surface-hover"
              >
                <X className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlyBooked((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-all ${
              onlyBooked
                ? 'bg-primary/15 border-primary/40 text-primary'
                : 'border-surface-border text-foreground-muted hover:text-foreground hover:bg-surface-hover'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Solo fasce con prenotati
          </button>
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-2 ${
                    isSelected
                      ? 'bg-primary/15 border-primary text-primary shadow-sm'
                      : 'border-surface-border bg-background/60 text-foreground-muted hover:text-foreground'
                  }`}
                >
                  <span>
                    {DAY_NAMES_SHORT[idx]} {d.getDate()}
                    {isToday ? ' · Oggi' : ''}
                  </span>
                  <span className="text-[10px] font-mono opacity-80">
                    ({dayCount})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ========================================== */}
        {/* SEAMLESS DYNAMIC CALENDAR TIME-GRID        */}
        {/* ========================================== */}
        <div className="overflow-x-auto max-h-[calc(100vh-300px)] overflow-y-auto relative">
          <div className={viewMode === 'week' ? 'min-w-[1000px]' : 'min-w-[360px]'}>
            {/* Sticky Day Headers */}
            <div
              className="sticky top-0 z-30 grid border-b border-surface-border bg-surface/95 backdrop-blur-md"
              style={{
                gridTemplateColumns: `72px repeat(${visibleDays.length}, minmax(0, 1fr))`,
              }}
            >
              <div className="py-2.5 px-2 border-r border-surface-border flex flex-col items-center justify-center text-[10px] font-mono text-foreground-subtle">
                <Clock className="w-3.5 h-3.5 mb-0.5 text-primary/70" />
                ORA
              </div>

              {visibleDays.map(({ date, idx }) => {
                const iso = formatDateIso(date);
                const isToday = iso === todayIso;
                const dayCount = weekStats.perDay[iso] ?? 0;
                return (
                  <div
                    key={iso}
                    className={`py-2.5 px-3 border-r last:border-r-0 border-surface-border flex items-center justify-between transition-colors ${
                      isToday
                        ? 'bg-primary/[0.08] border-t-2 border-t-primary'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          isToday ? 'text-primary' : 'text-foreground-subtle'
                        }`}
                      >
                        {DAY_NAMES_SHORT[idx]}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-extrabold transition-all ${
                          isToday
                            ? 'bg-primary text-primary-foreground shadow-glow'
                            : 'text-foreground'
                        }`}
                      >
                        {date.getDate()}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        isToday
                          ? 'bg-primary/20 text-primary'
                          : dayCount > 0
                            ? 'bg-surface-hover text-foreground-muted'
                            : 'text-foreground-subtle/50'
                      }`}
                    >
                      {dayCount}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Time Rows */}
            {weekQuery.isLoading ? (
              <div className="p-16 text-center text-foreground-muted">
                <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-primary" />
                <p className="text-xs">Caricamento calendario...</p>
              </div>
            ) : (
              visibleTimeSlots.map((slot) => {
                const nextH = getNextHour(slot);
                const isCurrentHour = slot === currentHourStr;

                return (
                  <div
                    key={slot}
                    className={`grid border-b last:border-b-0 border-surface-border/70 min-h-[88px] ${
                      isCurrentHour ? 'bg-primary/[0.025]' : ''
                    }`}
                    style={{
                      gridTemplateColumns: `72px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {/* Time Gutter */}
                    <div className="border-r border-surface-border px-2 pt-2 flex flex-col items-end justify-start bg-background/40">
                      <span
                        className={`font-mono text-[11px] font-bold leading-none ${
                          isCurrentHour ? 'text-primary' : 'text-foreground-muted'
                        }`}
                      >
                        {slot}
                      </span>
                      <span className="font-mono text-[9px] text-foreground-subtle mt-0.5">
                        {nextH}
                      </span>
                      {isCurrentHour && (
                        <span className="mt-1.5 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-primary/20 text-primary border border-primary/30">
                          ORA
                        </span>
                      )}
                    </div>

                    {/* Day Cells */}
                    {visibleDays.map(({ date, idx }) => {
                      const iso = formatDateIso(date);
                      const isToday = iso === todayIso;
                      const key = `${iso}_${slot}`;
                      const slotList = weekQuery.data?.slots?.[key] ?? [];
                      const count = weekQuery.data?.counts?.[key] ?? slotList.length;
                      const style = getTrafficStyle(count);
                      const fillPercent = Math.min(
                        100,
                        Math.round((count / SLOT_CAPACITY) * 100),
                      );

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
                          className={`relative border-r last:border-r-0 border-surface-border/70 p-1.5 cursor-pointer transition-all group ${
                            isToday ? 'bg-primary/[0.03]' : ''
                          } hover:bg-surface-hover/50 ${
                            dimmed ? 'opacity-25' : 'opacity-100'
                          } ${
                            normalizedGridSearch && matchesSearch && count > 0
                              ? 'ring-2 ring-inset ring-primary'
                              : ''
                          }`}
                        >
                          {/* Live Current-Time Red Line */}
                          {isToday && isCurrentHour && (
                            <div
                              className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                              style={{ top: `${currentMinutePercent}%` }}
                            >
                              <span className="w-2 h-2 rounded-full bg-red-500 -ml-1 shadow-[0_0_8px_#ef4444]" />
                              <div className="flex-1 h-[1.5px] bg-red-500/90" />
                            </div>
                          )}

                          {count > 0 ? (
                            <div
                              className={`h-full w-full rounded-xl border overflow-hidden flex flex-col pl-2.5 pr-2 py-1.5 relative transition-all duration-150 group-hover:-translate-y-[1px] group-hover:shadow-md ${style.eventBg} ${style.eventBorder}`}
                            >
                              {/* Left 3px glowing bar */}
                              <div
                                className={`absolute left-0 top-0 bottom-0 w-[3px] ${style.leftBar}`}
                              />

                              {/* Header: status dot + time + count */}
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dotStyle}`}
                                  />
                                  <span className="text-[10px] font-mono font-semibold text-foreground-muted truncate">
                                    {slot}
                                  </span>
                                </div>
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold leading-none ${style.badgeClass}`}
                                >
                                  {count}/{SLOT_CAPACITY}
                                </span>
                              </div>

                              {/* Mini Occupancy Progress Bar */}
                              <div className="w-full h-1 rounded-full bg-black/25 overflow-hidden mb-1.5">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${style.progressColor}`}
                                  style={{ width: `${fillPercent}%` }}
                                />
                              </div>

                              {/* Attendee Chips */}
                              <div className="space-y-0.5 overflow-hidden">
                                {previewList.map((c) => (
                                  <div
                                    key={c.id}
                                    className="text-[11px] leading-tight flex items-center justify-between gap-1 truncate"
                                  >
                                    <span className="truncate font-medium text-foreground">
                                      {c.userFullName}
                                    </span>
                                    {c.isGuest ? (
                                      <span className="text-[9px] font-bold text-amber-400 shrink-0">
                                        Ospite
                                      </span>
                                    ) : c.clientCode ? (
                                      <span className="font-mono text-[9px] text-foreground-subtle shrink-0">
                                        #{c.clientCode}
                                      </span>
                                    ) : null}
                                  </div>
                                ))}
                                {extraCount > 0 && (
                                  <div className="text-[10px] font-semibold text-primary">
                                    +{extraCount} altri
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="h-full w-full rounded-xl border border-dashed border-transparent group-hover:border-primary/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-lg">
                                <Plus className="w-3 h-3" />
                                Prenota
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
                <p className="text-xs text-foreground-muted font-medium mt-0.5">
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
                {slotReservations.length} / {SLOT_CAPACITY}
              </span>
            </div>

            {/* Add Client to Slot */}
            {canEdit && (
              <div className="card p-4">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-3">
                  <UserPlus className="w-4 h-4 text-primary" />
                  Aggiungi Cliente a Questa Fascia
                </h3>

                <form onSubmit={handleSlotAddSubmit} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-foreground-muted mb-1">
                      Cerca Cliente
                    </label>
                    <ClientAutocomplete
                      selected={slotClient}
                      onSelect={setSlotClient}
                      placeholder="Digita cognome, nome o #ID cliente..."
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-foreground-muted mb-1">
                      Note (Opzionali)
                    </label>
                    <input
                      type="text"
                      value={slotNotes}
                      onChange={(e) => setSlotNotes(e.target.value)}
                      placeholder="Es. Personal Trainer, Recupero lezione, ecc."
                      className="input text-xs py-2 w-full"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="btn-primary w-full py-2 text-xs font-bold"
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
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-primary" />
                  Clienti Prenotati ({slotReservations.length})
                </h3>
                <input
                  type="text"
                  value={slotBookedFilter}
                  onChange={(e) => setSlotBookedFilter(e.target.value)}
                  placeholder="Filtra prenotati..."
                  className="input min-h-8 py-1 px-2.5 text-[11px] w-44"
                />
              </div>

              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {slotQuery.isLoading ? (
                  <div className="p-6 text-center text-foreground-muted text-xs">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1.5 text-primary" />
                    Caricamento clienti prenotati...
                  </div>
                ) : filteredSlotReservations.length === 0 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed border-surface-border text-foreground-muted text-xs bg-surface/40">
                    <UserCheck className="w-5 h-5 mx-auto mb-1.5 opacity-50" />
                    {slotReservations.length === 0
                      ? 'Nessun cliente prenotato per questa fascia.'
                      : 'Nessun risultato corrisponde alla ricerca.'}
                  </div>
                ) : (
                  filteredSlotReservations.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-surface border border-surface-border hover:border-primary/40 transition-all"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {r.isGuest && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/40 uppercase">
                              Ospite Esterno
                            </span>
                          )}
                          {r.clientCode && (
                            <span className="px-1.5 py-0.5 rounded bg-surface-hover text-foreground-muted font-mono font-extrabold text-[11px]">
                              #{r.clientCode}
                            </span>
                          )}
                          {r.userId ? (
                            <Link
                              to={`/clients/${r.userId}`}
                              className="text-xs font-bold text-foreground hover:text-primary truncate transition-colors"
                            >
                              {r.userFullName}
                            </Link>
                          ) : (
                            <span className="text-xs font-bold text-foreground truncate">
                              {r.userFullName}
                            </span>
                          )}
                          {r.userPhone && (
                            <a
                              href={`tel:${r.userPhone}`}
                              className="text-primary hover:underline font-mono text-xs inline-flex items-center gap-1 bg-surface-hover px-2 py-0.5 rounded-md"
                            >
                              <Phone className="w-3 h-3" />
                              {r.userPhone}
                            </a>
                          )}
                        </div>
                        {r.notes && (
                          <p className="text-xs text-primary font-medium mt-1 flex items-center gap-1">
                            <Info className="w-3 h-3 shrink-0" />
                            {r.notes}
                          </p>
                        )}
                      </div>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="p-1.5 rounded-lg text-foreground-muted hover:text-red-400 hover:bg-red-500/10 ml-2 shrink-0 transition-colors"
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
              <CalendarPlus className="w-5 h-5 text-primary" />
              Nuova Prenotazione
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleGeneralSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-foreground-muted mb-1.5">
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
                <label className="block text-xs font-semibold text-foreground-muted mb-1.5">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={genDate}
                  onChange={(e) => setGenDate(e.target.value)}
                  className="input text-sm w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground-muted mb-1.5">
                  Fascia Oraria
                </label>
                <select
                  required
                  value={genSlot}
                  onChange={(e) => setGenSlot(e.target.value)}
                  className="input text-sm font-mono font-medium w-full"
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
              <label className="block text-xs font-semibold text-foreground-muted mb-1.5">
                Note (Opzionali)
              </label>
              <input
                type="text"
                value={genNotes}
                onChange={(e) => setGenNotes(e.target.value)}
                placeholder="Es. Recupero, PT, ecc."
                className="input text-sm w-full"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-surface-border">
              <button
                type="button"
                onClick={() => setGeneralModalOpen(false)}
                className="btn-ghost text-sm"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-primary text-sm"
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
