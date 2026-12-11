import { httpClient } from '@core/api/httpClient';

export interface EmailClientItem {
  id: string;
  clientCode: number | null;
  firstName: string;
  lastName: string;
  fullName?: string | null;
  email: string | null;
  fiscalCode?: string | null;
}

export interface EmailTemplateItem {
  id: string;
  name: string;
  category?: string;
  icon?: string;
  colorClass?: string;
  subject: string;
  body: string;
}

export interface SendEmailRequest {
  userId: string | null;
  email: string | null;
  subject: string;
  body: string;
}

export interface SendAllEmailRequest {
  subject: string;
  body: string;
}

export interface SendAllEmailResponse {
  status?: string;
  queued?: number;
  totalSent?: number;
  totalFailed?: number;
}

export const communicationsApi = {
  listClients: () =>
    httpClient.get<{ content: EmailClientItem[] }>('/api/users?size=500&sort=lastName'),
  listTemplates: () =>
    httpClient.get<EmailTemplateItem[]>('/api/gym/settings/email-templates'),
  sendEmail: (payload: SendEmailRequest) =>
    httpClient.post<void>('/api/emails/send', payload),
  sendAll: (payload: SendAllEmailRequest) =>
    httpClient.post<SendAllEmailResponse>('/api/emails/send-all', payload),
};
