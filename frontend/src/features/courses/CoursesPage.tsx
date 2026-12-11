import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { PermissionGuard } from '@core/auth/guards';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@core/components/ui/dialog';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { coursesApi } from './api';

export function CoursesPage() {
  const qc = useQueryClient();
  const [courseOpen, setCourseOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);

  const [courseName, setCourseName] = useState('');
  const [courseTypeId, setCourseTypeId] = useState('');
  const [instructor, setInstructor] = useState('');
  const [maxPart, setMaxPart] = useState('20');
  const [typeName, setTypeName] = useState('');

  const coursesQuery = useQuery({ queryKey: ['courses'], queryFn: coursesApi.listCourses });
  const typesQuery = useQuery({ queryKey: ['course-types'], queryFn: coursesApi.listTypes });

  const createCourse = useMutation({
    mutationFn: coursesApi.createCourse,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['courses'] });
      toast.success('Corso creato');
      setCourseOpen(false);
      setCourseName('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore creazione corso'),
  });

  const deleteCourse = useMutation({
    mutationFn: coursesApi.deleteCourse,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['courses'] });
      toast.success('Corso eliminato');
    },
  });

  const createType = useMutation({
    mutationFn: coursesApi.createType,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['course-types'] });
      toast.success('Tipologia corso creata');
      setTypeOpen(false);
      setTypeName('');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Errore creazione tipologia'),
  });

  const courseTypes = typesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Corsi</h1>
          <p className="text-sm text-muted-foreground">Discipline, corsi attivi e istruttori</p>
        </div>

        <PermissionGuard permission="SUBSCRIPTION_WRITE">
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setTypeOpen(true)}>
              <Plus className="h-4 w-4" />
              Nuova Tipologia
            </Button>
            <Button
              onClick={() => {
                setCourseTypeId(courseTypes[0]?.id ?? '');
                setCourseOpen(true);
              }}
              disabled={courseTypes.length === 0}
            >
              <Plus className="h-4 w-4" />
              Nuovo Corso
            </Button>
          </div>
        </PermissionGuard>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(coursesQuery.data ?? []).map((c) => (
          <Card key={c.id}>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle className="text-base">{c.name}</CardTitle>
                <CardDescription>
                  {c.courseTypeName ?? '—'} · {c.instructorName || 'Nessun istruttore'}
                </CardDescription>
              </div>
              <Badge variant={c.active ? 'success' : 'secondary'}>
                {c.active ? 'Attivo' : 'Disattivo'}
              </Badge>
            </CardHeader>
            <CardContent className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Capienza: {c.maxParticipants ?? 'Illimitata'}</span>
              <PermissionGuard permission="SUBSCRIPTION_WRITE">
                <Button variant="ghost" size="icon" onClick={() => deleteCourse.mutate(c.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </PermissionGuard>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={courseOpen} onOpenChange={setCourseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuovo Corso</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCourse.mutate({
                courseTypeId,
                name: courseName.trim(),
                instructorName: instructor.trim() || undefined,
                maxParticipants: maxPart ? Number(maxPart) : undefined,
                active: true,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Tipologia *</Label>
              <select
                value={courseTypeId}
                onChange={(e) => setCourseTypeId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                required
              >
                {courseTypes.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Nome Corso *</Label>
              <Input value={courseName} onChange={(e) => setCourseName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Istruttore</Label>
                <Input value={instructor} onChange={(e) => setInstructor(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Max Partecipanti</Label>
                <Input type="number" min="1" value={maxPart} onChange={(e) => setMaxPart(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCourseOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={createCourse.isPending}>
                Crea Corso
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={typeOpen} onOpenChange={setTypeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuova Tipologia Corso</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createType.mutate({ name: typeName.trim(), active: true });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input value={typeName} onChange={(e) => setTypeName(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTypeOpen(false)}>
                Annulla
              </Button>
              <Button type="submit" disabled={createType.isPending}>
                Crea
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
