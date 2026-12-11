import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  ChevronRight,
  Cpu,
  Database,
  KeyRound,
  Lock,
  Mail,
  Palette,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { ApiError } from '@core/api/httpClient';
import { useAuth } from '@core/auth/AuthContext';
import { settingsApi } from './api';
import { StaffSection } from './StaffSection';
import { RolesSection } from './RolesSection';
import { SecurityPinSection } from './SecurityPinSection';
import { AsdSection } from './AsdSection';
import { AppearanceSection } from './AppearanceSection';
import { HardwareNfcSection } from './HardwareNfcSection';
import { EmailSmtpSection } from './EmailSmtpSection';
import { BackupSection } from './BackupSection';
import { GdprSection } from './GdprSection';

type SectionKey =
  | 'staff'
  | 'roles'
  | 'security'
  | 'asd'
  | 'appearance'
  | 'hardware'
  | 'email'
  | 'backup'
  | 'gdpr';

const VALID_SECTIONS = new Set<SectionKey>([
  'staff',
  'roles',
  'security',
  'asd',
  'appearance',
  'hardware',
  'email',
  'backup',
  'gdpr',
]);

export function SettingsPage() {
  const { user } = useAuth();
  const canAccessBackup = user?.role === 'PLATFORM_ADMIN';

  const [activeSection, setActiveSection] = useState<SectionKey>(() => {
    try {
      const saved = sessionStorage.getItem('gymflow_settings_section');
      if (saved && VALID_SECTIONS.has(saved as SectionKey)) {
        return saved as SectionKey;
      }
    } catch {
      // ignore storage errors
    }
    return 'staff';
  });

  const [staffForbidden, setStaffForbidden] = useState(false);
  const [rolesForbidden, setRolesForbidden] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['settings', 'gym'],
    queryFn: settingsApi.getSettings,
  });

  const permissionsQuery = useQuery({
    queryKey: ['settings', 'permissions'],
    queryFn: settingsApi.listPermissions,
    retry: false,
  });

  const rolesQuery = useQuery({
    queryKey: ['settings', 'roles'],
    queryFn: settingsApi.listRoles,
    retry: false,
  });

  useEffect(() => {
    if (rolesQuery.error instanceof ApiError && rolesQuery.error.status === 403) {
      setRolesForbidden(true);
      if (activeSection === 'roles') {
        setActiveSection('security');
      }
    }
  }, [rolesQuery.error, activeSection]);

  function selectSection(section: SectionKey) {
    setActiveSection(section);
    try {
      sessionStorage.setItem('gymflow_settings_section', section);
    } catch {
      // ignore storage errors
    }
  }

  function renderNavButton(
    key: SectionKey,
    label: string,
    iconBgClass: string,
    icon: React.ReactNode,
    hidden = false,
  ) {
    if (hidden) return null;
    const isActive = activeSection === key;
    return (
      <button
        key={key}
        type="button"
        onClick={() => selectSection(key)}
        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] whitespace-nowrap shrink-0 text-left w-auto lg:w-full border transition-all ${
          isActive
            ? 'bg-primary/15 border-primary/30 text-foreground font-semibold'
            : 'border-transparent text-foreground-muted hover:bg-white/[0.04] hover:text-foreground font-medium'
        }`}
      >
        <span
          className={`flex items-center justify-center w-7 h-7 rounded-[7px] shrink-0 ${iconBgClass}`}
        >
          {icon}
        </span>
        <span>{label}</span>
        <ChevronRight
          className={`hidden lg:block w-3.5 h-3.5 ml-auto transition-opacity ${
            isActive ? 'opacity-100 text-primary' : 'opacity-40'
          }`}
        />
      </button>
    );
  }

  return (
    <div className="app-page max-w-6xl">
      {/* Page Header */}
      <div className="page-header border-b border-surface-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Impostazioni Palestra
          </h1>
          <p className="text-xs sm:text-sm text-foreground-muted mt-1">
            Configura operatori, sicurezza, dati ASD, hardware NFC, email e backup.
          </p>
        </div>
      </div>

      {/* Settings Layout */}
      <div className="flex flex-col lg:flex-row items-start gap-6">
        {/* Inner Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 lg:sticky lg:top-0">
          <nav
            className="card p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible"
            aria-label="Categorie impostazioni"
          >
            <span className="hidden lg:block px-3 pt-2 pb-1 text-[10px] font-bold tracking-wider text-foreground-subtle uppercase select-none">
              Account &amp; Sicurezza
            </span>

            {renderNavButton(
              'staff',
              'Operatori',
              'bg-primary/15 text-primary',
              <ShieldCheck className="w-4 h-4" />,
              staffForbidden,
            )}
            {renderNavButton(
              'roles',
              'Ruoli & Permessi',
              'bg-indigo-500/15 text-indigo-400',
              <KeyRound className="w-4 h-4" />,
              rolesForbidden,
            )}
            {renderNavButton(
              'security',
              'Sicurezza PIN',
              'bg-amber-500/15 text-amber-400',
              <Lock className="w-4 h-4" />,
            )}

            <div className="hidden lg:block my-1.5 border-t border-surface-border" />
            <span className="hidden lg:block px-3 pt-1 pb-1 text-[10px] font-bold tracking-wider text-foreground-subtle uppercase select-none">
              Palestra
            </span>

            {renderNavButton(
              'asd',
              'Dati ASD',
              'bg-emerald-500/15 text-emerald-400',
              <Building2 className="w-4 h-4" />,
            )}
            {renderNavButton(
              'appearance',
              'Aspetto',
              'bg-pink-500/15 text-pink-400',
              <Palette className="w-4 h-4" />,
            )}

            <div className="hidden lg:block my-1.5 border-t border-surface-border" />
            <span className="hidden lg:block px-3 pt-1 pb-1 text-[10px] font-bold tracking-wider text-foreground-subtle uppercase select-none">
              Sistema &amp; Rete
            </span>

            {renderNavButton(
              'hardware',
              'Hardware NFC',
              'bg-sky-500/15 text-sky-400',
              <Cpu className="w-4 h-4" />,
            )}
            {renderNavButton(
              'email',
              'Email & SMTP',
              'bg-violet-500/15 text-violet-400',
              <Mail className="w-4 h-4" />,
            )}
            {renderNavButton(
              'backup',
              'Backup',
              'bg-teal-500/15 text-teal-400',
              <Database className="w-4 h-4" />,
              !canAccessBackup,
            )}

            <div className="hidden lg:block my-1.5 border-t border-surface-border" />
            <span className="hidden lg:block px-3 pt-1 pb-1 text-[10px] font-bold tracking-wider text-foreground-subtle uppercase select-none">
              Legale &amp; Privacy
            </span>

            {renderNavButton(
              'gdpr',
              'Termini & GDPR',
              'bg-cyan-500/15 text-cyan-400',
              <Scale className="w-4 h-4" />,
            )}
          </nav>
        </aside>

        {/* Content Panels */}
        <div className="flex-1 w-full min-w-0 space-y-6">
          {activeSection === 'staff' && !staffForbidden && (
            <StaffSection
              roles={rolesQuery.data ?? []}
              permissionsCatalog={permissionsQuery.data ?? []}
              onForbidden={() => {
                setStaffForbidden(true);
                setActiveSection('security');
              }}
            />
          )}

          {activeSection === 'roles' && !rolesForbidden && (
            <RolesSection
              roles={rolesQuery.data ?? []}
              isLoading={rolesQuery.isLoading}
              permissionsCatalog={permissionsQuery.data ?? []}
            />
          )}

          {activeSection === 'security' && (
            <SecurityPinSection settings={settingsQuery.data} />
          )}

          {activeSection === 'asd' && (
            <AsdSection settings={settingsQuery.data} />
          )}

          {activeSection === 'appearance' && (
            <AppearanceSection settings={settingsQuery.data} />
          )}

          {activeSection === 'hardware' && (
            <HardwareNfcSection settings={settingsQuery.data} />
          )}

          {activeSection === 'email' && <EmailSmtpSection />}

          {activeSection === 'backup' && canAccessBackup && <BackupSection />}

          {activeSection === 'gdpr' && (
            <GdprSection settings={settingsQuery.data} />
          )}
        </div>
      </div>
    </div>
  );
}
