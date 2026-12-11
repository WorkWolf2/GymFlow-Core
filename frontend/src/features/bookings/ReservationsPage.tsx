import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  Info,
  Loader2,
  Phone,
  Plus,
  PlusCircle,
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

function formatDisplayDate(d: Date): string {
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

function getNextHour(slot: string): string {
  const h = Number.parseInt(slot.split(':')[0] ?? '0', 10);
  return `${String(h + 1).padStart(2, '0')}:00`;
}

function getTrafficStyle(count: number) {
  if (count === 0) {
    return {
      level: 'EMPTY' as TrafficLevel,
      cellClass:
        'bg-surface/40 hover:bg-surface/75 text-txt-muted border border-surface-border/60',
      badgeClass: 'bg-surface-elevated text-txt-muted',
      badgeText: '0',
      pillColor: 'bg-txt-muted',
      accentBarColor: '',
      bannerClass: 'bg-surface border-surface-border text-txt-secondary',
      iconClass: 'bg-surface-elevated text-txt-muted',
      statusTitle: 'Fascia Libera',
      desc: 'Nessun cliente attualmente prenotato in questa fascia oraria.',
    };
  }
  if (count < 12) {
    return {
      level: 'LOW' as TrafficLevel,
      cellClass:
        'bg-surface hover:bg-surface-elevated text-txt-primary border border-surface-border',
      badgeClass: 'bg-emerald-500/15 text-emerald-400 font-bold',
      badgeText: `${count} presenze`,
      pillColor: 'bg-emerald-400',
      accentBarColor: '#4ade80',
      bannerClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
      iconClass: 'bg-emerald-500/20 text-emerald-400',
      statusTitle: 'Affluenza Regolare',
      desc: `Ci sono ${count} persone prenotate. Ampia disponibilità.`,
    };
  }
  if (count <= 16) {
    return {
      level: 'MEDIUM' as TrafficLevel,
      cellClass:
        'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/35',
      badgeClass: 'bg-amber-400 text-black font-black',
      badgeText: `${count} presenze`,
      pillColor: 'bg-amber-400',
      accentBarColor: '#fbbf24',
      bannerClass: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
      iconClass: 'bg-amber-500/20 text-amber-300',
      statusTitle: 'Fascia Gialla - Affluenza Sostenuta',
      desc: `Attenzione: ci sono ${count} persone prenotate (soglia 12-16).`,
    };
  }
  return {
    level: 'HIGH' as TrafficLevel,
    cellClass:
      'bg-red-500/20 hover:bg-red-500/30 text-red-100 border border-red-500/45',
    badgeClass: 'bg-red-500 text-white font-black animate-pulse',
    badgeText: `${count} (PICCO)`,
    pillColor: 'bg-red-500',
    accentBarColor: '#f87171',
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
  const todayIso = formatDateIso(new Date());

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
    queryFn: () =>
      bookingsApi.getSlot(activeSlot!.date, activeSlot!.timeSlot),
    enabled: Boolean(activeSlot),
  });

  const createMutation = useMutation({
    mutationFn: bookingsApi.createReservation,
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      toast.success('Prenotazione confermata!');
      if (activeSlot && activeSlot.date === vars.reservationDate && activeSlot.timeSlot === vars.timeSlot) {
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

  const weekLabel = useMemo(() => {
    const start = weekQuery.data?.startDate
      ? new Date(`${weekQuery.data.startDate}T00:00:00`)
      : currentMonday;
    const end = weekQuery.data?.endDate
      ? new Date(`${weekQuery.data.endDate}T00:00:00`)
      : dayDates[6] ?? currentMonday;
    return `${start.toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'long',
    })} – ${end.toLocaleDateString('it-IT', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}`;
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
  const visibleDays = viewMode === 'week'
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
    <div className="app-page max-w-full pb-10 select-none">
      {/* ========================================== */}
      {/* TOP CONTROL BAR                            */}
      {/* ========================================== */}
      <div className="card p-4 border border-surface-border bg-surface shadow-card">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Title & Week Interval */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/15 border border-brand-500/30 text-brand-400 flex items-center justify-center shrink-0">
              <CalendarRange className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-txt-primary tracking-tight">
                Tabella Oraria Prenotazioni
              </h1>
              <p className="text-xs font-bold text-brand-400 mt-0.5 capitalize">
                {weekLabel}
              </p>
            </div>
          </div>

          {/* Navigation & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Week / Day View Switch */}
            <div className="inline-flex items-center rounded-xl bg-surface-elevated p-1 border border-surface-border">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'week'
                    ? 'bg-surface text-txt-primary shadow-sm border border-surface-border'
                    : 'text-txt-muted hover:text-txt-primary'
                }`}
              >
                Settimana
              </button>
              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'day'
                    ? 'bg-surface text-txt-primary shadow-sm border border-surface-border'
                    : 'text-txt-muted hover:text-txt-primary'
                }`}
              >
                Giorno
              </button>
            </div>

            {/* Prev / Today / Next */}
            <div className="inline-flex items-center rounded-xl bg-surface-elevated p-1 border border-surface-border">
              <button
                type="button"
                onClick={() => handleShiftWeek(-7)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-surface text-txt-muted hover:text-txt-primary transition-all text-xs font-bold"
                title="Settimana precedente"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Prec</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCurrentMonday(getMonday(now));
                  const day = now.getDay();
                  setSelectedDayIndex(day === 0 ? 6 : day - 1);
                }}
                className="px-3 py-1.5 text-xs font-bold rounded-lg bg-surface hover:bg-surface-elevated text-txt-primary transition-all shadow-sm border border-surface-border"
              >
                Oggi
              </button>
              <button
                type="button"
                onClick={() => handleShiftWeek(7)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-surface text-txt-muted hover:text-txt-primary transition-all text-xs font-bold"
                title="Settimana successiva"
              >
                <span className="hidden sm:inline">Succ</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Date Picker */}
            <input
              type="date"
              value={mondayIso}
              onChange={(e) => handleJumpDate(e.target.value)}
              className="input py-1.5 px-2.5 text-xs w-auto font-mono rounded-xl cursor-pointer"
              title="Vai a una data specifica"
            />

            {user?.gymSlug && (
              <a
                href={`/prenota/${user.gymSlug}`}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost border border-surface-border text-xs px-3 py-2 rounded-xl"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pagina Pubblica</span>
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
                className="btn-primary text-xs px-3.5 py-2 rounded-xl shadow-glow"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Nuova Prenotazione</span>
              </button>
            )}
          </div>
        </div>

        {/* Day selector strip when in Day View */}
        {viewMode === 'day' && (
          <div className="mt-3 pt-3 border-t border-surface-border flex flex-wrap gap-1.5">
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
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
                    isSelected
                      ? 'bg-brand-500/20 border-brand-400 text-brand-400'
                      : 'bg-surface-elevated/60 border-surface-border text-txt-secondary hover:text-txt-primary'
                  }`}
                >
                  <span>
                    {DAY_NAMES[idx]} {formatDisplayDate(d)}
                    {isToday ? ' ★' : ''}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-surface text-[10px] font-mono">
                    {dayCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Legend, Grid Search & Weekly KPI Strip */}
        <div className="mt-4 pt-3.5 border-t border-surface-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          {/* Interactive Legend Chips */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-txt-muted uppercase tracking-wider text-[10px] mr-0.5">
              Legenda:
            </span>

            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'LOW' ? null : 'LOW'))}
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all ${
                levelFilter === 'LOW'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 ring-1 ring-emerald-400'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
              <span>0 - 11 (Regolare)</span>
            </button>

            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'MEDIUM' ? null : 'MEDIUM'))}
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                levelFilter === 'MEDIUM'
                  ? 'bg-amber-500/30 border-amber-400 text-amber-200 ring-1 ring-amber-400'
                  : 'bg-amber-500/20 border-amber-500/50 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
              <span>12 - 16 (Gialla)</span>
            </button>

            <button
              type="button"
              onClick={() => setLevelFilter((f) => (f === 'HIGH' ? null : 'HIGH'))}
              className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-all ${
                levelFilter === 'HIGH'
                  ? 'bg-red-500/35 border-red-400 text-red-200 ring-1 ring-red-400'
                  : 'bg-red-500/25 border-red-500/70 text-red-300 hover:bg-red-500/30'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
              <span>16+ (Rossa - Picco)</span>
            </button>

            {levelFilter && (
              <button
                type="button"
                onClick={() => setLevelFilter(null)}
                className="text-[11px] text-txt-muted hover:text-txt-primary inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-elevated"
              >
                <X className="w-3 h-3" />
                Reset filtro
              </button>
            )}
          </div>

          {/* Grid search + KPI badges */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-txt-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={gridSearch}
                onChange={(e) => setGridSearch(e.target.value)}
                placeholder="Cerca cliente nella griglia..."
                className="input pl-8 pr-7 py-1 text-xs w-full rounded-lg"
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

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-txt-muted text-xs">Settimana:</span>
              <span className="px-2.5 py-1 rounded-lg bg-brand-500/15 text-brand-400 font-black text-xs border border-brand-500/35">
                {weekStats.totalWeek}
              </span>
              <span className="text-txt-muted text-xs">Oggi:</span>
              <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                {weekStats.todayTotal}
              </span>
              <span className="text-txt-muted text-xs hidden sm:inline">Picco:</span>
              <span className="px-2 py-1 rounded-lg bg-surface-elevated text-txt-secondary font-bold text-xs border border-surface-border hidden sm:inline-flex">
                {weekStats.peak}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================== */}
      {/* SCHEDULE MATRIX                            */}
      {/* ========================================== */}
      <div className="w-full overflow-x-auto max-h-[calc(100vh-230px)] overflow-y-auto relative">
        <table
          className={`w-full border-separate border-spacing-[4px] text-left ${
            viewMode === 'week' ? 'min-w-[1040px] table-fixed' : 'min-w-[320px]'
          }`}
        >
          <thead className="sticky top-0 z-30">
            <tr>
              <th className="w-[96px] min-w-[96px] max-w-[96px] sticky left-0 z-40 p-2 rounded-2xl text-center align-middle bg-surface border border-surface-border shadow-sm">
                <div className="flex flex-col items-center justify-center gap-0.5">
                  <Clock3 className="w-3.5 h-3.5 text-brand-400 opacity-80" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-txt-muted">
                    ORE
                  </span>
                </div>
              </th>

              {visibleDays.map(({ date, idx }) => {
                const iso = formatDateIso(date);
                const isToday = iso === todayIso;
                const dayCount = weekStats.perDay[iso] ?? 0;
                return (
                  <th
                    key={iso}
                    className={`p-2.5 rounded-2xl text-center align-middle transition-all border ${
                      isToday
                        ? 'bg-brand-500/15 border-brand-400/50 shadow-sm'
                        : 'bg-surface border-surface-border'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-txt-primary">
                        {DAY_NAMES[idx]}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                          isToday
                            ? 'bg-brand-500/25 text-brand-300'
                            : 'bg-surface-elevated text-txt-muted'
                        }`}
                      >
                        {dayCount}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] font-semibold mt-0.5 ${
                        isToday ? 'text-brand-400 font-bold' : 'text-txt-muted'
                      }`}
                    >
                      {formatDisplayDate(date)}
                      {isToday ? ' ★' : ''}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {weekQuery.isLoading ? (
              <tr>
                <td
                  colSpan={visibleDays.length + 1}
                  className="p-16 text-center text-txt-muted"
                >
                  <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-brand-400" />
                  Caricamento fasce orarie e prenotazioni in corso...
                </td>
              </tr>
            ) : (
              TIME_SLOTS.map((slot, rowIdx) => {
                const nextH = getNextHour(slot);
                const isAltRow = Math.floor(rowIdx / 2) % 2 === 1;
                return (
                  <tr
                    key={slot}
                    className={`h-[88px] ${isAltRow ? 'bg-white/[0.01]' : ''}`}
                  >
                    {/* Sticky Time Cell */}
                    <td className="w-[96px] min-w-[96px] max-w-[96px] sticky left-0 z-20 p-0 align-middle rounded-2xl overflow-hidden bg-surface border border-surface-border">
                      <div className="h-full flex flex-col items-center justify-center gap-0.5 relative">
                        <div className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-2xl bg-brand-500" />
                        <div className="font-mono font-black text-sm text-txt-primary leading-none">
                          {slot}
                        </div>
                        <div className="font-mono text-[10px] text-txt-muted font-medium leading-none mt-0.5">
                          {nextH}
                        </div>
                      </div>
                    </td>

                    {/* Day Cells */}
                    {visibleDays.map(({ date, idx }) => {
                      const iso = formatDateIso(date);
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
                        <td key={key} className="p-[2px] align-top h-[88px]">
                          <button
                            type="button"
                            onClick={() =>
                              openSlotModal(iso, slot, DAY_NAMES[idx] ?? '')
                            }
                            className={`h-full w-full p-2 rounded-2xl text-left cursor-pointer transition-all duration-150 flex flex-col active:scale-[0.98] overflow-hidden relative group ${
                              style.cellClass
                            } ${dimmed ? 'opacity-25' : 'opacity-100'} ${
                              normalizedGridSearch && matchesSearch && count > 0
                                ? 'ring-2 ring-brand-400'
                                : ''
                            }`}
                          >
                            {style.accentBarColor && (
                              <div
                                className={`absolute top-0 left-0 right-0 h-[2px] rounded-t-2xl ${
                                  style.level === 'HIGH' ? 'animate-pulse' : ''
                                }`}
                                style={{ backgroundColor: style.accentBarColor }}
                              />
                            )}

                            {/* Count badge */}
                            <div className="flex items-center justify-end gap-1 shrink-0 mb-1">
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] leading-none ${style.badgeClass}`}
                              >
                                {style.badgeText}
                              </span>
                            </div>

                            {/* Client chips */}
                            {slotList.length > 0 ? (
                              <div className="space-y-[3px] overflow-hidden w-full">
                                {previewList.map((c) => (
                                  <div
                                    key={c.id}
                                    className="text-[10px] px-1.5 py-[2px] rounded-lg overflow-hidden w-full flex items-center justify-between gap-1 bg-black/25"
                                  >
                                    <span className="truncate font-semibold text-txt-primary">
                                      {c.userFullName}
                                    </span>
                                    {c.isGuest && (
                                      <span className="px-1 py-0.5 rounded text-[8px] font-black bg-amber-500/30 text-amber-300 border border-amber-500/40 uppercase shrink-0">
                                        Ospite
                                      </span>
                                    )}
                                    {c.clientCode && (
                                      <span className="font-mono text-[9px] text-brand-400 shrink-0">
                                        #{c.clientCode}
                                      </span>
                                    )}
                                  </div>
                                ))}
                                {extraCount > 0 && (
                                  <div className="text-[9px] font-black text-center text-brand-400 flex items-center justify-center gap-0.5">
                                    <span>+ altri {extraCount}</span>
                                    <ArrowRight className="w-2.5 h-2.5" />
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="flex-1 flex items-center justify-center">
                                <Plus className="w-4 h-4 text-txt-muted opacity-20 group-hover:opacity-70 transition-opacity" />
                              </div>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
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
                className={`px-3 py-1 text-xs rounded-lg shrink-0 ${activeSlotStyle.badgeClass}`}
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
