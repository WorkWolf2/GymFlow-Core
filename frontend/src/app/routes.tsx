import { Navigate, Route, Routes } from 'react-router-dom';
import { FeatureGate, ProtectedRoute } from '@core/auth/guards';
import { AppShell } from '@core/components/layout/AppShell';
import { LoginPage } from '@features/auth/LoginPage';
import { ChangePasswordPage } from '@features/auth/ChangePasswordPage';
import { OnboardingPage } from '@features/auth/OnboardingPage';
import { FeatureLockedPage, LicenseExpiredPage, SuspendedPage } from '@features/auth/StatusPages';
import { DashboardPage } from '@features/dashboard/DashboardPage';
import { MembersPage } from '@features/members/MembersPage';
import { MemberFormPage } from '@features/members/MemberFormPage';
import { MemberDetailPage } from '@features/members/MemberDetailPage';
import { SubscriptionsPage } from '@features/subscriptions/SubscriptionsPage';
import { CoursesPage } from '@features/courses/CoursesPage';
import { PaymentsPage } from '@features/payments/PaymentsPage';
import { AccessesPage } from '@features/access/AccessesPage';
import { ReservationsPage } from '@features/bookings/ReservationsPage';
import { PublicBookingPage } from '@features/bookings/PublicBookingPage';
import { EmailsPage } from '@features/communications/EmailsPage';
import { ReportsPage } from '@features/reports/ReportsPage';
import { ActivityPage } from '@features/activity/ActivityPage';
import { SettingsPage } from '@features/settings/SettingsPage';
import { PlatformLayout } from '@features/platform/PlatformLayout';
import { PlatformLoginPage } from '@features/platform/PlatformLoginPage';
import { PlatformTenantsPage } from '@features/platform/PlatformTenantsPage';
import { PlatformPlansPage } from '@features/platform/PlatformPlansPage';
import { PlatformUsagePage } from '@features/platform/PlatformUsagePage';
import { GYMFLOW_NAV_ITEMS } from './navigation';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/suspended" element={<SuspendedPage />} />
      <Route path="/prenota" element={<PublicBookingPage />} />
      <Route path="/prenota/:slug" element={<PublicBookingPage />} />
      <Route path="/p/:slug/prenota" element={<PublicBookingPage />} />
      <Route path="/booking" element={<PublicBookingPage />} />

      <Route path="/platform/login" element={<PlatformLoginPage />} />
      <Route path="/platform" element={<PlatformLayout />}>
        <Route index element={<Navigate to="/platform/tenants" replace />} />
        <Route path="tenants" element={<PlatformTenantsPage />} />
        <Route path="plans" element={<PlatformPlansPage />} />
        <Route path="usage" element={<PlatformUsagePage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route path="/license-expired" element={<LicenseExpiredPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />

        <Route element={<AppShell brandName="GymFlow" navItems={GYMFLOW_NAV_ITEMS} />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/clients" element={<MembersPage />} />
          <Route path="/clients/new" element={<MemberFormPage />} />
          <Route path="/clients/:id" element={<MemberDetailPage />} />
          <Route path="/subscriptions" element={<SubscriptionsPage />} />
          <Route
            path="/courses"
            element={
              <FeatureGate featureKey="COURSES" featureName="Gestione Corsi">
                <CoursesPage />
              </FeatureGate>
            }
          />
          <Route path="/payments" element={<PaymentsPage />} />
          <Route
            path="/accesses"
            element={
              <FeatureGate featureKey="NFC_BRIDGE" featureName="Accessi & Tornelli NFC">
                <AccessesPage />
              </FeatureGate>
            }
          />
          <Route
            path="/reservations"
            element={
              <FeatureGate featureKey="PUBLIC_BOOKING" featureName="Prenotazioni Corsi">
                <ReservationsPage />
              </FeatureGate>
            }
          />
          <Route
            path="/emails"
            element={
              <FeatureGate featureKey="BULK_EMAIL" featureName="Comunicazioni Email">
                <EmailsPage />
              </FeatureGate>
            }
          />
          <Route
            path="/reports"
            element={
              <FeatureGate featureKey="ADVANCED_REPORTS" featureName="Report & Statistiche">
                <ReportsPage />
              </FeatureGate>
            }
          />
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/feature-locked" element={<FeatureLockedPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
