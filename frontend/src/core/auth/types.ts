export interface TenantSummary {
  id: string;
  name: string;
  slug?: string;
  role?: string;
}

export interface UserSession {
  userId: string;
  gymId: string;
  gymName: string;
  gymSlug: string;
  email: string;
  fullName: string;
  role: string;
  permissions: string[];
  gyms: TenantSummary[];
  planCode: string;
  planName: string;
  planFeatures: Record<string, unknown>;
  licenseValid: boolean;
  mustChangePassword: boolean;
  pinRequired: boolean;
}
