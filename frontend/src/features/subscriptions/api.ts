import { httpClient } from '@core/api/httpClient';
import type { SubscriptionType, SubscriptionTypeRequest, UnpaidSubscriptionItem } from './types';

export const subscriptionsApi = {
  listTypes: () => httpClient.get<SubscriptionType[]>('/api/subscription-types'),
  createType: (payload: SubscriptionTypeRequest) =>
    httpClient.post<SubscriptionType>('/api/subscription-types', payload),
  updateType: (id: string, payload: SubscriptionTypeRequest) =>
    httpClient.put<SubscriptionType>(`/api/subscription-types/${id}`, payload),
  deleteType: (id: string) => httpClient.del<void>(`/api/subscription-types/${id}`),
  listUnpaid: () => httpClient.get<UnpaidSubscriptionItem[]>('/api/dashboard/unpaid-subscriptions'),
  markPaid: (subscriptionId: string, paid: boolean) =>
    httpClient.patch<unknown>(`/api/subscriptions/${subscriptionId}/paid`, { paid }),
};
