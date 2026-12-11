import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRealtime } from '@core/ws/useRealtime';
import { dashboardApi } from './api';

export function useDashboardData() {
  const qc = useQueryClient();

  useRealtime('/topic/realtime', (ev) => {
    const entity = ev.entity?.toUpperCase();
    if (!entity || ['ACCESS', 'USER', 'SUBSCRIPTION', 'PAYMENT', 'MEDICAL_CERTIFICATE'].includes(entity)) {
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    }
  });

  const summary = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: dashboardApi.getSummary,
  });

  const analytics = useQuery({
    queryKey: ['dashboard', 'analytics'],
    queryFn: dashboardApi.getAnalytics,
  });

  const expiringSubscriptions = useQuery({
    queryKey: ['dashboard', 'expiring-subscriptions'],
    queryFn: dashboardApi.getExpiringSubscriptions,
  });

  const expiringCertificates = useQuery({
    queryKey: ['dashboard', 'expiring-certificates'],
    queryFn: dashboardApi.getExpiringCertificates,
  });

  const unpaidSubscriptions = useQuery({
    queryKey: ['dashboard', 'unpaid-subscriptions'],
    queryFn: dashboardApi.getUnpaidSubscriptions,
  });

  const recentAccesses = useQuery({
    queryKey: ['dashboard', 'recent-accesses'],
    queryFn: dashboardApi.getRecentAccesses,
  });

  return {
    summary,
    analytics,
    expiringSubscriptions,
    expiringCertificates,
    unpaidSubscriptions,
    recentAccesses,
  };
}
