import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import { httpClient, ApiError } from '@core/api/httpClient';
import { Button } from '@core/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@core/components/ui/card';
import { Input } from '@core/components/ui/input';
import { Label } from '@core/components/ui/label';

export function EmailsPage() {
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'single') {
        await httpClient.post('/api/emails/send', { email: email.trim(), subject, body });
        return 'Email inviata';
      }
      const res = await httpClient.post<{ sentCount?: number }>('/api/emails/send-all', { subject, body });
      return `Invio massivo completato (${res?.sentCount ?? 0} destinatari)`;
    },
    onSuccess: (msg) => {
      toast.success(msg);
      setSubject('');
      setBody('');
      if (mode === 'single') setEmail('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Errore invio email'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5 lg:space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Comunicazioni Email</h1>
          <p className="page-subtitle">Invio singolo o massivo ai soci con email valida</p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button variant={mode === 'single' ? 'default' : 'outline'} size="sm" onClick={() => setMode('single')}>
          <Mail className="h-4 w-4" />
          Singola
        </Button>
        <Button variant={mode === 'bulk' ? 'default' : 'outline'} size="sm" onClick={() => setMode('bulk')}>
          <Send className="h-4 w-4" />
          Massiva (tutti i soci)
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{mode === 'single' ? 'Invia Email Singola' : 'Invia Email Massiva'}</CardTitle>
          <CardDescription>Puoi usare i segnaposto {'{nome}'} e {'{scadenza}'} nel testo.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMutation.mutate();
            }}
            className="space-y-4"
          >
            {mode === 'single' && (
              <div className="space-y-1.5">
                <Label>Destinatario *</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Oggetto *</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Messaggio *</Label>
              <textarea
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                className="w-full rounded-md border border-input bg-transparent p-3 text-sm"
              />
            </div>
            <Button type="submit" disabled={sendMutation.isPending}>
              <Send className="h-4 w-4" />
              {sendMutation.isPending ? 'Invio in corso...' : 'Invia Email'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
