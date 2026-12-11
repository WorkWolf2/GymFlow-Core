import { httpClient } from '@core/api/httpClient';

export interface PlatformAdminSession {
  adminId: string;
  email: string;
  fullName: string;
  role: string;
}

export interface PlatformTenant {
  id: string;
  name: string;
  slug: string;
  status: string;
  planCode?: string;
  planName?: string;
  licenseExpiresAt?: string | null;
  activeUsersCount?: number;
  [key: string]: unknown;
}

export interface PlatformPlan {
  id: string;
  code: string;
  name: string;
  monthlyPrice?: number;
  maxMembers?: number;
  features?: Record<string, unknown>;
  [key: string]: unknown;
}

export const platformApi = {
  login: (payload: { email: string; password: string }) =>
    httpClient.post('/api/platform/auth/login', payload),
  logout: () => httpClient.post('/api/platform/auth/logout'),
  me: () => httpClient.get<PlatformAdminSession>('/api/platform/auth/me'),

  listTenants: () => httpClient.get<PlatformTenant[]>('/api/platform/tenants'),
  createTenant: (payload: {
    name: string;
    slug: string;
    adminEmail: string;
    adminPassword: string;
    planCode?: string;
  }) => httpClient.post('/api/platform/tenants', payload),
  extendLicense: (gymId: string, days: number) =>
    httpClient.post(`/api/platform/tenants/${gymId}/extend`, { days }),
  changePlan: (gymId: string, planCode: string) =>
    httpClient.post(`/api/platform/tenants/${gymId}/plan`, { planCode }),
  resetAdminPassword: (gymId: string, newPassword: string) =>
    httpClient.post(`/api/platform/tenants/${gymId}/reset-password`, { newPassword }),
  suspendTenant: (gymId: string, reason?: string) =>
    httpClient.post(`/api/platform/tenants/${gymId}/suspend`, { reason }),
  activateTenant: (gymId: string) => httpClient.post(`/api/platform/tenants/${gymId}/activate`),
  exportTenant: (gymId: string) => httpClient.blob(`/api/platform/tenants/${gymId}/export`),
  purgeTenant: (gymId: string) => httpClient.del(`/api/platform/tenants/${gymId}/purge`),

  listPlans: () => httpClient.get<PlatformPlan[]>('/api/platform/plans'),
  getUsage: () => httpClient.get<Array<Record<string, unknown>>>('/api/platform/usage'),
};
