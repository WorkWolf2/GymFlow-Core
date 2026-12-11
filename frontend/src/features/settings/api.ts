import { httpClient } from '@core/api/httpClient';

export interface StaffMember {
  id: string;
  firstName: string;
  lastName: string | null;
  fullName?: string | null;
  email: string;
  roleId: string | number | null;
  roleName: string;
  active: boolean;
}

export interface StaffRequest {
  firstName: string;
  lastName: string;
  email: string;
  password?: string;
  roleId: string;
  active: boolean;
}

export interface PermissionCatalogItem {
  name: string;
  label?: string;
  description?: string;
  module?: string;
}

export interface RoleItem {
  id: string | number;
  name: string;
  description: string | null;
  isSystem?: boolean;
  system?: boolean;
  assignedUsersCount?: number;
  permissions: Array<string | { name: string }>;
}

export interface RoleRequest {
  name: string;
  description: string;
  permissions: string[];
}

export interface GymSettingsData {
  asdName?: string;
  asdLegalAddress?: string;
  asdFiscalCode?: string;
  asdVatNumber?: string;
  asdRasdNumber?: string;
  asdAffiliation?: string;
  stopAndGoPrice?: number | string | null;
  receiptTaxNote?: string;
  publicBookingAccentColor?: string;
  nfcEnabled?: boolean;
  nfcIp?: string;
  nfcPort?: number;
  nfcRelaySeconds?: number;
  bridgeApiKey?: string | boolean;
  pinEnabled?: boolean;
  hasPin?: boolean;
  pinCode?: string;
  gdprDpoEmail?: string;
  gdprRetentionDays?: number;
  gdprTermsText?: string;
  gdprPrivacyPolicy?: string;
  [key: string]: unknown;
}

export interface SmtpSettingsData {
  smtpHost?: string;
  smtpPort?: number;
  smtpUsername?: string;
  smtpPassword?: string;
  smtpStarttls?: boolean;
  hasPassword?: boolean;
}

export interface SettingsTemplateItem {
  id: string;
  name: string;
  category?: string;
  colorClass?: string;
  icon?: string;
  subject: string;
  body: string;
}

export interface BackupFileItem {
  name: string;
  size: number;
  lastModified: string | number;
}

export interface BackupStatusResponse {
  enabled: boolean;
  count: number;
  maxFiles: number;
  backups: BackupFileItem[];
}

export const settingsApi = {
  // Staff
  listStaff: () => httpClient.get<StaffMember[]>('/api/staff'),
  createStaff: (payload: StaffRequest) => httpClient.post<StaffMember>('/api/staff', payload),
  updateStaff: (id: string, payload: StaffRequest) =>
    httpClient.put<StaffMember>(`/api/staff/${id}`, payload),
  deleteStaff: (id: string) => httpClient.del<void>(`/api/staff/${id}`),

  // Roles & Permissions
  listPermissions: () => httpClient.get<PermissionCatalogItem[]>('/api/roles/permissions'),
  listRoles: () => httpClient.get<RoleItem[]>('/api/roles'),
  createRole: (payload: RoleRequest) => httpClient.post<RoleItem>('/api/roles', payload),
  updateRole: (id: string | number, payload: RoleRequest) =>
    httpClient.put<RoleItem>(`/api/roles/${id}`, payload),
  deleteRole: (id: string | number) => httpClient.del<void>(`/api/roles/${id}`),

  // Gym Settings
  getSettings: () => httpClient.get<GymSettingsData>('/api/gym/settings'),
  saveSettings: (payload: Partial<GymSettingsData>) =>
    httpClient.post<GymSettingsData>('/api/gym/settings', payload),

  // SMTP
  getSmtp: () => httpClient.get<SmtpSettingsData>('/api/gym/settings/smtp'),
  saveSmtp: (payload: SmtpSettingsData) =>
    httpClient.post<SmtpSettingsData>('/api/gym/settings/smtp', payload),
  testSmtp: (payload: SmtpSettingsData) =>
    httpClient.post<{ message?: string }>('/api/gym/settings/smtp/test', payload),
  sendTestEmail: (toEmail: string) =>
    httpClient.post<{ message?: string }>('/api/gym/settings/smtp/send-test', { toEmail }),

  // Templates
  listEmailTemplates: () =>
    httpClient.get<SettingsTemplateItem[]>('/api/gym/settings/email-templates'),
  saveEmailTemplates: (list: SettingsTemplateItem[]) =>
    httpClient.post<SettingsTemplateItem[]>('/api/gym/settings/email-templates', list),
  listExpirationTemplates: () =>
    httpClient.get<SettingsTemplateItem[]>('/api/gym/settings/expiration-templates'),
  saveExpirationTemplates: (list: SettingsTemplateItem[]) =>
    httpClient.post<SettingsTemplateItem[]>('/api/gym/settings/expiration-templates', list),

  // Backup
  getBackupStatus: () => httpClient.get<BackupStatusResponse>('/api/backup/status'),
  createAndDownloadBackup: async (): Promise<{ blob: Blob; filename: string }> => {
    const blob = await httpClient.blob('/api/backup/create', { method: 'POST' });
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return { blob, filename: `gymflow-backup-${stamp}.sql` };
  },
};
