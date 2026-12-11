import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Badge } from '@core/components/ui/badge';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { bookingsApi } from './api';

export function PublicBookingPage() {
  const { slug } = useParams<{ slug?: string }>();
  const qc = useQueryClient();

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedSlot, setSelectedSlot] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [booked, setBooked] = useState(false);

  const gymQuery = useQuery({
    queryKey: ['public-gym', slug ?? 'default'],
    queryFn: () => bookingsApi.getPublicGym(slug),
  });

  const availabilityQuery = useQuery({
    queryKey: ['public-availability', slug ?? 'default', date],
    queryFn: () => bookingsApi.getPublicAvailability(date, slug),
    enabled: gymQuery.data?.publicBookingEnabled !== false,
  });

  const bookMutation = useMutation({
    mutationFn: () =>
      bookingsApi.createPublicReservation(
        {
          gymId: gymQuery.data?.id,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          reservationDate: date,
          timeSlot: selectedSlot,
          notes: notes.trim() || undefined,
        },
        slug,
      ),
    onSuccess: () => {
      setBooked(true);
      void qc.invalidateQueries({ queryKey: ['public-availability'] });
      toast.success('Prenotazione confermata!');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore prenotazione'),
  });

  const gym = gymQuery.data;
  const accent = gym?.bookingAccentColor ?? '#6366f1';

  if (gym && !gym.publicBookingEnabled) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <div className="mx-auto mb-2 rounded-full bg-muted p-3">
              <Lock className="h-6 w-6 text-muted-foreground" />
            </div>
            <CardTitle>Prenotazioni Online non attive</CardTitle>
            <CardDescription>
              Le prenotazioni online non sono incluse nel piano attivo di {gym.name}.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight" style={{ color: accent }}>
            {gym?.name ?? 'Prenotazione Palestra'}
          </h1>
          {gym?.address && <p className="mt-1 text-sm text-muted-foreground">{gym.address}</p>}
        </div>

        {booked ? (
          <Card className="text-center">
            <CardHeader>
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
              <CardTitle>Prenotazione Confermata</CardTitle>
              <CardDescription>
                Ti aspettiamo il {date} alle {selectedSlot}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => {
                  setBooked(false);
                  setSelectedSlot('');
                }}
              >
                Nuova Prenotazione
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Scegli giorno e fascia oraria</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-1.5">
                <Label htmlFor="booking-date">Data</Label>
                <Input
                  id="booking-date"
                  type="date"
                  value={date}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedSlot('');
                  }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {(availabilityQuery.data?.slots ?? []).map((slot) => (
                  <button
                    key={slot.timeSlot}
                    type="button"
                    disabled={slot.isPast}
                    onClick={() => setSelectedSlot(slot.timeSlot)}
                    style={
                      selectedSlot === slot.timeSlot
                        ? { borderColor: accent, backgroundColor: `${accent}22` }
                        : undefined
                    }
                    className="flex flex-col items-center rounded-lg border p-2 text-xs transition hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="font-semibold">{slot.timeSlot}</span>
                    <Badge variant="secondary" className="mt-1 text-[10px]">
                      {slot.count} iscritti
                    </Badge>
                  </button>
                ))}
              </div>

              {selectedSlot && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    bookMutation.mutate();
                  }}
                  className="space-y-4 border-t pt-4"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Nome e Cognome *</Label>
                      <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Telefono *</Label>
                      <Input value={phone} onChange={(e) => setPhone(e.target.value)} required />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Email</Label>
                      <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Note</Label>
                      <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    style={{ backgroundColor: accent }}
                    disabled={bookMutation.isPending}
                  >
                    {bookMutation.isPending ? 'Invio...' : `Conferma per le ${selectedSlot}`}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
