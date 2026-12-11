import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Pencil, Plus, Search, Tag, Trash2 } from 'lucide-react';
import { useAuth } from '@core/auth/AuthContext';
import { useRealtime } from '@core/ws/useRealtime';
import type { RealtimeEvent } from '@core/ws/StompClient';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { ConfirmDialog } from '@core/components/feedback/ConfirmDialog';
import { toast } from 'sonner';
import {
  coursesApi,
  type CourseItem,
  type CourseRequest,
  type CourseTypeItem,
  type CourseTypeRequest,
} from './api';

const COLOR_PRESETS = [
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
];

const DEFAULT_COLOR = '#6366f1';

type TabKey = 'courses' | 'course-types';
type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

function normalizeHexColor(value: string, fallback = DEFAULT_COLOR): string {
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function CoursesPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('ROLE_ADMIN') || hasPermission('COURSE_WRITE');

  const [activeTab, setActiveTab] = useState<TabKey>('courses');

  // Filters - Corsi
  const [courseSearch, setCourseSearch] = useState('');
  const [courseTypeFilter, setCourseTypeFilter] = useState('');
  const [courseStatusFilter, setCourseStatusFilter] = useState<StatusFilter>('ALL');

  // Filters - Tipi di Corso
  const [typeSearch, setTypeSearch] = useState('');
  const [typeStatusFilter, setTypeStatusFilter] = useState<StatusFilter>('ALL');

  // Course Type modal state
  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<CourseTypeItem | null>(null);
  const [typeName, setTypeName] = useState('');
  const [typeDescription, setTypeDescription] = useState('');
  const [typeColor, setTypeColor] = useState(DEFAULT_COLOR);
  const [typeColorHex, setTypeColorHex] = useState(DEFAULT_COLOR);
  const [typeActive, setTypeActive] = useState(true);

  // Course modal state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseItem | null>(null);
  const [courseTypeId, setCourseTypeId] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseInstructor, setCourseInstructor] = useState('');
  const [courseMaxParticipants, setCourseMaxParticipants] = useState('');
  const [courseColor, setCourseColor] = useState(DEFAULT_COLOR);
  const [courseColorHex, setCourseColorHex] = useState(DEFAULT_COLOR);
  const [courseDescription, setCourseDescription] = useState('');
  const [courseActive, setCourseActive] = useState(true);

  // Delete confirm dialogs
  const [deleteTypeTarget, setDeleteTypeTarget] = useState<CourseTypeItem | null>(null);
  const [deleteCourseTarget, setDeleteCourseTarget] = useState<CourseItem | null>(null);

  const typesQuery = useQuery({
    queryKey: ['course-types'],
    queryFn: () => coursesApi.listTypes(false),
  });

  const coursesQuery = useQuery({
    queryKey: ['courses'],
    queryFn: () => coursesApi.listCourses(),
  });

  useRealtime('/topic/realtime', (msg: RealtimeEvent) => {
    const entity = (msg?.entity ?? '').toUpperCase();
    if (entity === 'COURSE' || entity === 'COURSE_TYPE') {
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      void queryClient.invalidateQueries({ queryKey: ['course-types'] });
    }
  });

  const allTypes = useMemo(() => typesQuery.data ?? [], [typesQuery.data]);
  const allCourses = useMemo(() => coursesQuery.data ?? [], [coursesQuery.data]);

  const filteredCourses = useMemo(() => {
    const search = courseSearch.trim().toLowerCase();
    return allCourses.filter((c) => {
      if (courseTypeFilter && c.courseTypeId !== courseTypeFilter) return false;
      if (courseStatusFilter === 'ACTIVE' && !c.active) return false;
      if (courseStatusFilter === 'INACTIVE' && c.active) return false;
      if (search) {
        const hay = `${c.name} ${c.instructorName ?? ''} ${c.courseTypeName ?? ''} ${c.description ?? ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }, [allCourses, courseSearch, courseTypeFilter, courseStatusFilter]);

  const filteredTypes = useMemo(() => {
    const search = typeSearch.trim().toLowerCase();
    return allTypes.filter((t) => {
      if (typeStatusFilter === 'ACTIVE' && !t.active) return false;
      if (typeStatusFilter === 'INACTIVE' && t.active) return false;
      if (search) {
        const hay = `${t.name} ${t.description ?? ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }, [allTypes, typeSearch, typeStatusFilter]);

  const saveTypeMutation = useMutation({
    mutationFn: (payload: { id?: string; data: CourseTypeRequest }) =>
      payload.id
        ? coursesApi.updateType(payload.id, payload.data)
        : coursesApi.createType(payload.data),
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['course-types'] });
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      toast.success(vars.id ? 'Tipo di corso aggiornato' : 'Tipo di corso creato');
      setTypeModalOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Errore nel salvataggio del tipo di corso');
    },
  });

  const deleteTypeMutation = useMutation({
    mutationFn: (id: string) => coursesApi.deleteType(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['course-types'] });
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      toast.success('Tipo di corso eliminato');
      setDeleteTypeTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Impossibile eliminare il tipo di corso');
    },
  });

  const saveCourseMutation = useMutation({
    mutationFn: (payload: { id?: string; data: CourseRequest }) =>
      payload.id
        ? coursesApi.updateCourse(payload.id, payload.data)
        : coursesApi.createCourse(payload.data),
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      toast.success(vars.id ? 'Corso aggiornato' : 'Corso creato');
      setCourseModalOpen(false);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Errore nel salvataggio del corso');
    },
  });

  const deleteCourseMutation = useMutation({
    mutationFn: (id: string) => coursesApi.deleteCourse(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] });
      toast.success('Corso eliminato');
      setDeleteCourseTarget(null);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Impossibile eliminare il corso');
    },
  });

  function openNewTypeModal() {
    setEditingType(null);
    setTypeName('');
    setTypeDescription('');
    setTypeColor(DEFAULT_COLOR);
    setTypeColorHex(DEFAULT_COLOR);
    setTypeActive(true);
    setTypeModalOpen(true);
  }

  function openEditTypeModal(item: CourseTypeItem) {
    const color = item.color || DEFAULT_COLOR;
    setEditingType(item);
    setTypeName(item.name);
    setTypeDescription(item.description ?? '');
    setTypeColor(color);
    setTypeColorHex(color);
    setTypeActive(item.active);
    setTypeModalOpen(true);
  }

  function openNewCourseModal() {
    if (allTypes.length === 0) {
      toast.info('Crea prima almeno un Tipo di Corso');
      setActiveTab('course-types');
      return;
    }
    const firstType = allTypes.find((t) => t.active) ?? allTypes[0];
    const color = firstType?.color || DEFAULT_COLOR;
    setEditingCourse(null);
    setCourseTypeId(firstType?.id ?? '');
    setCourseName('');
    setCourseInstructor('');
    setCourseMaxParticipants('');
    setCourseColor(color);
    setCourseColorHex(color);
    setCourseDescription('');
    setCourseActive(true);
    setCourseModalOpen(true);
  }

  function openEditCourseModal(course: CourseItem) {
    const color = course.color || course.courseTypeColor || DEFAULT_COLOR;
    setEditingCourse(course);
    setCourseTypeId(course.courseTypeId);
    setCourseName(course.name);
    setCourseInstructor(course.instructorName ?? '');
    setCourseMaxParticipants(
      course.maxParticipants !== null && course.maxParticipants !== undefined
        ? String(course.maxParticipants)
        : '',
    );
    setCourseColor(color);
    setCourseColorHex(color);
    setCourseDescription(course.description ?? '');
    setCourseActive(course.active);
    setCourseModalOpen(true);
  }

  function handleCourseTypeChange(newTypeId: string) {
    setCourseTypeId(newTypeId);
    if (!editingCourse) {
      const selected = allTypes.find((t) => t.id === newTypeId);
      if (selected?.color) {
        setCourseColor(selected.color);
        setCourseColorHex(selected.color);
      }
    }
  }

  function handleSaveType(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = typeName.trim();
    if (!trimmed) {
      toast.error('Inserisci il nome del tipo di corso');
      return;
    }
    saveTypeMutation.mutate({
      id: editingType?.id,
      data: {
        name: trimmed,
        description: typeDescription.trim() || null,
        color: normalizeHexColor(typeColorHex, typeColor),
        active: typeActive,
      },
    });
  }

  function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!courseTypeId) {
      toast.error('Seleziona un tipo di corso');
      return;
    }
    const trimmed = courseName.trim();
    if (!trimmed) {
      toast.error('Inserisci il nome del corso');
      return;
    }
    const parsedMax = courseMaxParticipants.trim()
      ? Number.parseInt(courseMaxParticipants.trim(), 10)
      : null;

    saveCourseMutation.mutate({
      id: editingCourse?.id,
      data: {
        courseTypeId,
        name: trimmed,
        instructorName: courseInstructor.trim() || null,
        maxParticipants:
          parsedMax !== null && !Number.isNaN(parsedMax) ? parsedMax : null,
        color: normalizeHexColor(courseColorHex, courseColor),
        description: courseDescription.trim() || null,
        active: courseActive,
      },
    });
  }

  return (
    <div className="app-page">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Corsi &amp; Tipi di Corso</h1>
          <p className="page-subtitle">
            Gestisci le discipline e i corsi attivi nella palestra
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openNewTypeModal}
              className="btn-ghost border border-surface-border text-sm"
            >
              <Plus className="h-4 w-4" />
              Nuovo Tipo di Corso
            </button>
            <button
              type="button"
              onClick={openNewCourseModal}
              className="btn-primary text-sm"
            >
              <Plus className="h-4 w-4" />
              Nuovo Corso
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div
        className="flex gap-1 border-b border-surface-border"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'courses'}
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'courses'
              ? 'border-brand-400 text-brand-400'
              : 'border-transparent text-txt-muted hover:text-txt-primary'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            Corsi
            <span className="ml-1 px-1.5 py-0.5 text-[11px] rounded-full bg-surface-elevated text-txt-secondary">
              {allCourses.length}
            </span>
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'course-types'}
          onClick={() => setActiveTab('course-types')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'course-types'
              ? 'border-brand-400 text-brand-400'
              : 'border-transparent text-txt-muted hover:text-txt-primary'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Tag className="h-4 w-4" />
            Tipi di Corso
            <span className="ml-1 px-1.5 py-0.5 text-[11px] rounded-full bg-surface-elevated text-txt-secondary">
              {allTypes.length}
            </span>
          </span>
        </button>
      </div>

      {/* Tab Panel: Corsi */}
      {activeTab === 'courses' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-txt-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Cerca corso per nome o istruttore..."
                className="input pl-9 w-full text-sm"
              />
            </div>

            <select
              value={courseTypeFilter}
              onChange={(e) => setCourseTypeFilter(e.target.value)}
              className="input w-auto text-sm"
              aria-label="Filtra per tipo di corso"
            >
              <option value="">Tutti i tipi di corso</option>
              {allTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <select
              value={courseStatusFilter}
              onChange={(e) => setCourseStatusFilter(e.target.value as StatusFilter)}
              className="input w-auto text-sm"
              aria-label="Filtra per stato corso"
            >
              <option value="ALL">Tutti gli stati</option>
              <option value="ACTIVE">Solo attivi</option>
              <option value="INACTIVE">Disattivati</option>
            </select>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-elevated/60 text-[11px] uppercase tracking-wider text-txt-muted">
                    <th className="py-3 px-4 font-semibold">Corso</th>
                    <th className="py-3 px-4 font-semibold">Tipo</th>
                    <th className="py-3 px-4 font-semibold">Istruttore</th>
                    <th className="py-3 px-4 font-semibold text-center">Max Part.</th>
                    <th className="py-3 px-4 font-semibold text-center">Stato</th>
                    {canManage && (
                      <th className="py-3 px-4 font-semibold text-right">Azioni</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border/60 text-sm">
                  {coursesQuery.isLoading ? (
                    <tr>
                      <td
                        colSpan={canManage ? 6 : 5}
                        className="py-10 text-center text-txt-muted"
                      >
                        Caricamento corsi...
                      </td>
                    </tr>
                  ) : filteredCourses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 6 : 5}
                        className="py-12 text-center text-txt-muted"
                      >
                        Nessun corso trovato. Clicca &quot;Nuovo Corso&quot; per crearne uno.
                      </td>
                    </tr>
                  ) : (
                    filteredCourses.map((c) => {
                      const dotColor = c.color || c.courseTypeColor || DEFAULT_COLOR;
                      const badgeColor = c.courseTypeColor || dotColor;
                      return (
                        <tr
                          key={c.id}
                          className="hover:bg-surface-elevated/40 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-3.5 h-3.5 rounded-[4px] flex-shrink-0 border border-white/10"
                                style={{ backgroundColor: dotColor }}
                              />
                              <div>
                                <div className="font-semibold text-txt-primary">
                                  {c.name}
                                </div>
                                {c.description && (
                                  <div className="text-xs text-txt-muted line-clamp-1">
                                    {c.description}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                              style={{
                                backgroundColor: `${badgeColor}22`,
                                color: badgeColor,
                              }}
                            >
                              {c.courseTypeName || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-txt-secondary">
                            {c.instructorName || '-'}
                          </td>
                          <td className="py-3 px-4 text-center text-txt-secondary font-mono text-xs">
                            {c.maxParticipants ?? 'Illimitato'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {c.active ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400">
                                Attivo
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-elevated text-txt-muted">
                                Disattivo
                              </span>
                            )}
                          </td>
                          {canManage && (
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditCourseModal(c)}
                                  className="p-1.5 rounded-lg text-txt-muted hover:text-brand-400 hover:bg-surface-elevated transition-colors"
                                  title="Modifica corso"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteCourseTarget(c)}
                                  className="p-1.5 rounded-lg text-txt-muted hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                  title="Elimina corso"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab Panel: Tipi di Corso */}
      {activeTab === 'course-types' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="h-4 w-4 text-txt-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={typeSearch}
                onChange={(e) => setTypeSearch(e.target.value)}
                placeholder="Cerca tipo di corso..."
                className="input pl-9 w-full text-sm"
              />
            </div>

            <select
              value={typeStatusFilter}
              onChange={(e) => setTypeStatusFilter(e.target.value as StatusFilter)}
              className="input w-auto text-sm"
              aria-label="Filtra per stato tipo di corso"
            >
              <option value="ALL">Tutti gli stati</option>
              <option value="ACTIVE">Solo attivi</option>
              <option value="INACTIVE">Disattivati</option>
            </select>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-surface-border bg-surface-elevated/60 text-[11px] uppercase tracking-wider text-txt-muted">
                    <th className="py-3 px-4 font-semibold">Nome</th>
                    <th className="py-3 px-4 font-semibold">Descrizione</th>
                    <th className="py-3 px-4 font-semibold text-center">Stato</th>
                    {canManage && (
                      <th className="py-3 px-4 font-semibold text-right">Azioni</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border/60 text-sm">
                  {typesQuery.isLoading ? (
                    <tr>
                      <td
                        colSpan={canManage ? 4 : 3}
                        className="py-10 text-center text-txt-muted"
                      >
                        Caricamento tipi di corso...
                      </td>
                    </tr>
                  ) : filteredTypes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 4 : 3}
                        className="py-12 text-center text-txt-muted"
                      >
                        Nessun tipo di corso trovato. Clicca &quot;Nuovo Tipo di Corso&quot; per crearne uno.
                      </td>
                    </tr>
                  ) : (
                    filteredTypes.map((t) => {
                      const dotColor = t.color || DEFAULT_COLOR;
                      return (
                        <tr
                          key={t.id}
                          className="hover:bg-surface-elevated/40 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-3.5 h-3.5 rounded-[4px] flex-shrink-0 border border-white/10"
                                style={{ backgroundColor: dotColor }}
                              />
                              <span className="font-semibold text-txt-primary">
                                {t.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-txt-secondary text-xs">
                            {t.description || '-'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {t.active ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400">
                                Attivo
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-elevated text-txt-muted">
                                Disattivo
                              </span>
                            )}
                          </td>
                          {canManage && (
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditTypeModal(t)}
                                  className="p-1.5 rounded-lg text-txt-muted hover:text-brand-400 hover:bg-surface-elevated transition-colors"
                                  title="Modifica tipo"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTypeTarget(t)}
                                  className="p-1.5 rounded-lg text-txt-muted hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                  title="Elimina tipo"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Tipo di Corso */}
      <Dialog open={typeModalOpen} onOpenChange={(open) => !open && setTypeModalOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingType ? 'Modifica Tipo di Corso' : 'Nuovo Tipo di Corso'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveType} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1">
              Nome Tipo <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              value={typeName}
              onChange={(e) => setTypeName(e.target.value)}
              placeholder="Es. Sala Pesi, Functional, Yoga, CrossFit..."
              className="input w-full text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1">
              Descrizione
            </label>
            <textarea
              rows={2}
              value={typeDescription}
              onChange={(e) => setTypeDescription(e.target.value)}
              placeholder="Descrizione opzionale..."
              className="input w-full text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1.5">
              Colore Associato
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="color"
                value={typeColor}
                onChange={(e) => {
                  setTypeColor(e.target.value);
                  setTypeColorHex(e.target.value);
                }}
                className="w-10 h-10 rounded-lg border border-surface-border bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={typeColorHex}
                onChange={(e) => {
                  const val = e.target.value;
                  setTypeColorHex(val);
                  if (/^#[0-9a-fA-F]{6}$/.test(val.trim())) {
                    setTypeColor(val.trim());
                  }
                }}
                maxLength={7}
                className="input w-28 text-sm font-mono uppercase"
              />
              <div className="flex flex-wrap gap-1.5">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setTypeColor(preset);
                      setTypeColorHex(preset);
                    }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                      typeColor.toLowerCase() === preset.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: preset }}
                    title={preset}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="type-active-checkbox"
              type="checkbox"
              checked={typeActive}
              onChange={(e) => setTypeActive(e.target.checked)}
              className="rounded border-surface-border text-brand-500 focus:ring-brand-500"
            />
            <label
              htmlFor="type-active-checkbox"
              className="text-sm text-txt-secondary cursor-pointer"
            >
              Tipo di corso attivo
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
            <button
              type="button"
              onClick={() => setTypeModalOpen(false)}
              className="btn-ghost text-sm"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={saveTypeMutation.isPending}
              className="btn-primary text-sm"
            >
              {saveTypeMutation.isPending ? 'Salvataggio...' : 'Salva Tipo'}
            </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Corso */}
      <Dialog open={courseModalOpen} onOpenChange={(open) => !open && setCourseModalOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCourse ? 'Modifica Corso' : 'Nuovo Corso'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveCourse} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1">
              Tipo di Corso <span className="text-red-400">*</span>
            </label>
            <select
              required
              value={courseTypeId}
              onChange={(e) => handleCourseTypeChange(e.target.value)}
              className="input w-full text-sm"
            >
              <option value="">Seleziona tipo...</option>
              {allTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {!t.active ? ' (Disattivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1">
              Nome Corso <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="Es. Functional Training Mattina, Pilates Base..."
              className="input w-full text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-txt-secondary mb-1">
                Istruttore
              </label>
              <input
                type="text"
                value={courseInstructor}
                onChange={(e) => setCourseInstructor(e.target.value)}
                placeholder="Nome istruttore"
                className="input w-full text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-txt-secondary mb-1">
                Max Partecipanti
              </label>
              <input
                type="number"
                min={1}
                value={courseMaxParticipants}
                onChange={(e) => setCourseMaxParticipants(e.target.value)}
                placeholder="Vuoto = illimitati"
                className="input w-full text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1.5">
              Colore Associato
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="color"
                value={courseColor}
                onChange={(e) => {
                  setCourseColor(e.target.value);
                  setCourseColorHex(e.target.value);
                }}
                className="w-10 h-10 rounded-lg border border-surface-border bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={courseColorHex}
                onChange={(e) => {
                  const val = e.target.value;
                  setCourseColorHex(val);
                  if (/^#[0-9a-fA-F]{6}$/.test(val.trim())) {
                    setCourseColor(val.trim());
                  }
                }}
                maxLength={7}
                className="input w-28 text-sm font-mono uppercase"
              />
              <div className="flex flex-wrap gap-1.5">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCourseColor(preset);
                      setCourseColorHex(preset);
                    }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                      courseColor.toLowerCase() === preset.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: preset }}
                    title={preset}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-txt-secondary mb-1">
              Descrizione
            </label>
            <textarea
              rows={2}
              value={courseDescription}
              onChange={(e) => setCourseDescription(e.target.value)}
              placeholder="Descrizione opzionale..."
              className="input w-full text-sm"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="course-active-checkbox"
              type="checkbox"
              checked={courseActive}
              onChange={(e) => setCourseActive(e.target.checked)}
              className="rounded border-surface-border text-brand-500 focus:ring-brand-500"
            />
            <label
              htmlFor="course-active-checkbox"
              className="text-sm text-txt-secondary cursor-pointer"
            >
              Corso attivo e selezionabile negli abbonamenti
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-surface-border">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="btn-ghost text-sm"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={saveCourseMutation.isPending}
              className="btn-primary text-sm"
            >
              {saveCourseMutation.isPending ? 'Salvataggio...' : 'Salva Corso'}
            </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Tipo di Corso */}
      <ConfirmDialog
        open={Boolean(deleteTypeTarget)}
        onOpenChange={(open) => !open && setDeleteTypeTarget(null)}
        title="Elimina Tipo di Corso"
        description={`Eliminare il tipo di corso "${deleteTypeTarget?.name ?? ''}"? Eventuali corsi associati potrebbero bloccare l'eliminazione.`}
        confirmLabel="Elimina"
        destructive
        loading={deleteTypeMutation.isPending}
        onConfirm={() => {
          if (deleteTypeTarget) {
            deleteTypeMutation.mutate(deleteTypeTarget.id);
          }
        }}
      />

      {/* Confirm Delete Corso */}
      <ConfirmDialog
        open={Boolean(deleteCourseTarget)}
        onOpenChange={(open) => !open && setDeleteCourseTarget(null)}
        title="Elimina Corso"
        description={`Eliminare il corso "${deleteCourseTarget?.name ?? ''}"?`}
        confirmLabel="Elimina"
        destructive
        loading={deleteCourseMutation.isPending}
        onConfirm={() => {
          if (deleteCourseTarget) {
            deleteCourseMutation.mutate(deleteCourseTarget.id);
          }
        }}
      />
    </div>
  );
}
