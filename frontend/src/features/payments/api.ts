import { httpClient } from '@core/api/httpClient';
import type { PageResponse } from '@features/dashboard/types';

export type PaymentMethod = 'CASH' | 'CARD' | 'TRANSFER' | 'VOUCHER';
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

export interface CreatePaymentPayload {
  userId?: string;
  amount: number;
  grossAmount: number;
  discountAmount: number;
  method: PaymentMethod;
  type: PaymentType;
  paymentDate: string;
  notes?: string | null;
}

export const paymentsApi = {
  list: async (filterDate?: string): Promise<PaymentItem[]> => {
    if (filterDate) {
      return httpClient.get<PaymentItem[]>(
        `/api/payments/range?from=${encodeURIComponent(filterDate)}&to=${encodeURIComponent(filterDate)}`,
      );
    }
    const page = await httpClient.get<PageResponse<PaymentItem>>('/api/payments?size=100');
    return page.content ?? [];
  },

  create: (payload: CreatePaymentPayload) =>
    httpClient.post<PaymentItem>('/api/payments', payload),

  remove: (id: string) => httpClient.del<void>(`/api/payments/${id}`),

  downloadReport: (params: {
    format: 'csv' | 'pdf';
    from: string;
    to: string;
    type?: string;
    method?: string;
  }) => {
    const q = new URLSearchParams({ from: params.from, to: params.to });
    if (params.type && params.type !== 'ALL') q.set('type', params.type);
    if (params.method && params.method !== 'ALL') q.set('method', params.method);
    return httpClient.blob(`/api/payments/report/${params.format}?${q.toString()}`);
  },
};
