import { httpClient } from '@core/api/httpClient';
import type {
  AccessLogItem,
  DashboardAnalytics,
  DashboardSummary,
  ExpiringItem,
  PageResponse,
  UnpaidSubscription,
} from './types';

export const dashboardApi = {
  getSummary: () => httpClient.get<DashboardSummary>('/api/dashboard/summary'),
  getAnalytics: () => httpClient.get<DashboardAnalytics>('/api/dashboard/analytics'),
  getExpiringSubscriptions: () =>
    httpClient.get<ExpiringItem[]>('/api/dashboard/expiring-subscriptions'),
  getExpiringCertificates: () =>
    httpClient.get<ExpiringItem[]>('/api/dashboard/expiring-certificates'),
  getUnpaidSubscriptions: () =>
    httpClient.get<UnpaidSubscription[]>('/api/dashboard/unpaid-subscriptions'),
  getRecentAccesses: () =>
    httpClient.get<PageResponse<AccessLogItem>>('/api/accesses?page=0&size=8&sort=accessTime,desc'),
};
