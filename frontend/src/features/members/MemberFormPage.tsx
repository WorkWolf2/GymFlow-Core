import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@core/api/httpClient';
import { Card, CardContent, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';
import { Button } from '@core/components/ui/button';
import { useMemberMutations } from './hooks';

const memberSchema = z.object({
  firstName: z.string().min(1, 'Nome obbligatorio').max(80),
  lastName: z.string().min(1, 'Cognome obbligatorio').max(80),
  email: z.string().email('Email non valida').optional().or(z.literal('')),
  phone: z.string().optional(),
  birthDate: z.string().optional(),
  birthPlace: z.string().max(120).optional(),
  birthProvince: z.string().max(2).optional(),
  sex: z.enum(['', 'M', 'F']).optional(),
  fiscalCode: z.string().max(20).optional(),
  address: z.string().optional(),
  parentName: z.string().max(150).optional(),
  parentFiscalCode: z.string().max(20).optional(),
  notes: z.string().optional(),
});

export type MemberFormValues = z.infer<typeof memberSchema>;

export function MemberFormPage() {
  const navigate = useNavigate();
  const { createMember } = useMemberMutations();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: { sex: '' },
  });

  const onSubmit = async (values: MemberFormValues) => {
    try {
      const created = await createMember.mutateAsync({
        ...values,
        email: values.email || undefined,
        birthDate: values.birthDate || undefined,
        birthProvince: values.birthProvince?.toUpperCase() || undefined,
        fiscalCode: values.fiscalCode?.toUpperCase() || undefined,
      });
      toast.success('Cliente creato');
      navigate(`/clients/${created.id}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Errore creazione cliente');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/clients">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Nuovo Cliente</h1>
          <p className="text-sm text-muted-foreground">Inserisci i dati anagrafici del socio</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Anagrafica</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">Nome *</Label>
              <Input id="firstName" {...register('firstName')} />
              {errors.firstName && <p className="text-xs text-destructive">{errors.firstName.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lastName">Cognome *</Label>
              <Input id="lastName" {...register('lastName')} />
              {errors.lastName && <p className="text-xs text-destructive">{errors.lastName.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" {...register('email')} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Telefono</Label>
              <Input id="phone" {...register('phone')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="birthDate">Data di nascita</Label>
              <Input id="birthDate" type="date" {...register('birthDate')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sex">Sesso</Label>
              <select
                id="sex"
                {...register('sex')}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Non specificato</option>
                <option value="M">M</option>
                <option value="F">F</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="birthPlace">Comune di nascita</Label>
              <Input id="birthPlace" {...register('birthPlace')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="birthProvince">Provincia (2 lettere)</Label>
              <Input id="birthProvince" maxLength={2} {...register('birthProvince')} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="fiscalCode">Codice Fiscale</Label>
              <Input id="fiscalCode" {...register('fiscalCode')} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="address">Indirizzo</Label>
              <Input id="address" {...register('address')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="parentName">Genitore / Tutore (se minore)</Label>
              <Input id="parentName" {...register('parentName')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="parentFiscalCode">CF Genitore / Tutore</Label>
              <Input id="parentFiscalCode" {...register('parentFiscalCode')} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Note</Label>
              <textarea
                id="notes"
                rows={3}
                {...register('notes')}
                className="w-full rounded-md border border-input bg-transparent p-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button variant="outline" type="button" asChild>
                <Link to="/clients">Annulla</Link>
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Salvataggio...' : 'Crea Cliente'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
