import { httpClient } from '@core/api/httpClient';
import type { AccessLogItem, PageResponse } from '@features/dashboard/types';

export interface AccessStats {
  todayTotal?: number;
  todayGranted?: number;
  todayDenied?: number;
  [key: string]: unknown;
}

export interface GymDevice {
  id: string;
  name: string;
  deviceId?: string;
  ipAddress?: string;
  online?: boolean;
}

export const accessApi = {
  list: (page = 0, size = 20) =>
    httpClient.get<PageResponse<AccessLogItem>>(`/api/accesses?page=${page}&size=${size}&sort=accessTime,desc`),
  getStats: () => httpClient.get<AccessStats>('/api/accesses/stats'),
  openDoor: () => httpClient.post<{ sent: boolean }>('/api/accesses/open-door'),
  listDevices: () => httpClient.get<GymDevice[]>('/api/gym/devices'),
};
