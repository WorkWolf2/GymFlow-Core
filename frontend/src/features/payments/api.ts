import { httpClient } from '@core/api/httpClient';

export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER';
export type PaymentType = 'INCOME' | 'EXPENSE';

export interface PaymentItem {
  id: string;
  userId: string | null;
  userFullName: string | null;
  amount: number;
  grossAmount: number;
  discountAmount: number;
  type: PaymentType;
  method: PaymentMethod;
  paymentDate: string;
  notes: string | null;
}

export interface PaymentStats {
  totalToday?: number;
  totalMonth?: number;
  expensesMonth?: number;
  [key: string]: unknown;
}

export const paymentsApi = {
  list: (date?: string) =>
    httpClient.get<PaymentItem[]>(date ? `/api/payments?date=${date}` : '/api/payments'),
  getStats: () => httpClient.get<PaymentStats>('/api/payments/stats'),
  create: (payload: {
    amount: number;
    method: PaymentMethod;
    type: PaymentType;
    paymentDate: string;
    notes?: string;
  }) => httpClient.post<PaymentItem>('/api/payments', payload),
  remove: (id: string) => httpClient.del<void>(`/api/payments/${id}`),
  downloadCsv: (from: string, to: string) =>
    httpClient.blob(`/api/payments/report/csv?from=${from}&to=${to}`),
  downloadPdf: (from: string, to: string) =>
    httpClient.blob(`/api/payments/report/pdf?from=${from}&to=${to}`),
};
