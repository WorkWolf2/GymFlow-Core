export type CertificateStatus = 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'MISSING' | string;

export interface MemberPackageInfo {
  id: string;
  name: string;
  color?: string | null;
  remainingEntries: number | null;
  totalEntries: number | null;
  endDate: string | null;
}

export interface ReturnPrediction {
  score: number;
  activeBlocks: number;
  label: string;
  color: string;
}

export interface Member {
  id: string;
  clientCode: number | null;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  birthProvince: string | null;
  sex: string | null;
  fiscalCode: string | null;
  address: string | null;
  parentName: string | null;
  parentFiscalCode: string | null;
  minor: boolean;
  notes: string | null;
  avatarPath: string | null;
  docFrontPath: string | null;
  docBackPath: string | null;
  active: boolean;
  createdAt: string;
  hasActiveSubscription: boolean;
  certStatus: CertificateStatus;
  hasCertificate: boolean;
  certIssuedDate: string | null;
  certExpiryDate: string | null;
  certFilePath: string | null;
  nfcTagUid: string | null;
  lastAccessTime: string | null;
  daysSinceLastAccess: number | null;
  timeAgoText: string | null;
  returnPrediction?: ReturnPrediction | null;
  activePackages: MemberPackageInfo[];
}

export interface MemberRequest {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  birthPlace?: string;
  birthProvince?: string;
  sex?: string;
  fiscalCode?: string;
  address?: string;
  parentName?: string;
  parentFiscalCode?: string;
  notes?: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface DossierNote {
  id: string;
  content: string;
  authorName: string | null;
  createdAt: string;
}

export interface DossierProgress {
  id: string;
  recordedDate: string;
  weight: number | null;
  height: number | null;
  bodyFatPercentage: number | null;
  muscleMass: number | null;
  observations: string | null;
  progressNotes: string | null;
  nextCheckDate: string | null;
}

export interface DossierProgram {
  id: string;
  programFileUrl: string | null;
  startDate: string | null;
  reviewDate: string | null;
  changesMade: string | null;
  coachName: string | null;
}

export interface DossierDocument {
  id: string;
  name: string;
  url: string;
  description: string | null;
  uploadedAt: string;
}

export interface DossierField {
  id: string;
  fieldName: string;
  fieldValue: string;
  valueType: string;
}

export interface ClientDossier {
  userId: string;
  profile: Record<string, unknown> | null;
  progress: DossierProgress[];
  programs: DossierProgram[];
  notes: DossierNote[];
  documents: DossierDocument[];
  fields: DossierField[];
}
