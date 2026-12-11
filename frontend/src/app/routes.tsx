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
import { GYMFLOW_NAV_ITEMS } from './navigation';

function ModulePlaceholder({ title }: { title: string }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">
        Modulo pronto per l&apos;implementazione nelle fasi successive della roadmap.
      </p>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/suspended" element={<SuspendedPage />} />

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
          <Route path="/reservations" element={<ModulePlaceholder title="Prenotazioni" />} />
          <Route path="/emails" element={<ModulePlaceholder title="Comunicazioni Email" />} />
          <Route path="/reports" element={<ModulePlaceholder title="Report & Statistiche" />} />
          <Route path="/activity" element={<ModulePlaceholder title="Attività & Audit" />} />
          <Route path="/settings" element={<ModulePlaceholder title="Impostazioni" />} />
          <Route path="/feature-locked" element={<FeatureLockedPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
