import {
  Activity,
  CalendarDays,
  CreditCard,
  Dumbbell,
  FileBarChart,
  LayoutDashboard,
  Mail,
  QrCode,
  Repeat,
  Settings,
  Users,
} from 'lucide-react';
import type { NavItem } from '@core/components/layout/AppShell';

export const GYMFLOW_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, pinProtected: true },
  { label: 'Clienti', to: '/clients', icon: Users, permission: 'USER_READ' },
  { label: 'Abbonamenti', to: '/subscriptions', icon: Repeat, permission: 'SUBSCRIPTION_READ' },
  { label: 'Corsi', to: '/courses', icon: Dumbbell, permission: 'SUBSCRIPTION_READ', featureKey: 'COURSES' },
  { label: 'Incassi', to: '/payments', icon: CreditCard, permission: 'PAYMENT_READ', pinProtected: true },
  { label: 'Accessi', to: '/accesses', icon: QrCode, permission: 'ACCESS_READ', featureKey: 'NFC_BRIDGE' },
  { label: 'Prenotazioni', to: '/reservations', icon: CalendarDays, permission: 'USER_READ', featureKey: 'PUBLIC_BOOKING' },
  { label: 'Email', to: '/emails', icon: Mail, permission: 'USER_READ', featureKey: 'BULK_EMAIL' },
  { label: 'Report', to: '/reports', icon: FileBarChart, permission: 'REPORT_EXPORT', featureKey: 'ADVANCED_REPORTS' },
  { label: 'Attività', to: '/activity', icon: Activity, permission: 'AUDIT_READ' },
  { label: 'Impostazioni', to: '/settings', icon: Settings, permission: 'SETTINGS_WRITE', pinProtected: true },
];
