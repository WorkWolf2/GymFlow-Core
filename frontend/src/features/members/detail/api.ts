import { httpClient } from '@core/api/httpClient';
import type { AccessLogItem } from '@features/dashboard/types';
import type { PaymentItem } from '@features/payments/api';

export interface MemberSubscription {
  id: string;
  userId: string;
  subscriptionType?: {
    id: string;
    name: string;
    color?: string | null;
    type?: string | null;
  } | null;
  subscriptionTypeId?: string;
  subscriptionTypeName?: string;
  type?: string;
  color?: string | null;
  courseId?: string | null;
  courseName?: string | null;
  courseTypeName?: string | null;
  courseColor?: string | null;
  startDate: string;
  endDate: string;
  price: number;
  paid: boolean;
  paymentMethod?: string | null;
  remainingEntries?: number | null;
  totalEntries?: number | null;
  active: boolean;
  suspended?: boolean;
  suspendedFrom?: string | null;
  suspendedTo?: string | null;
  stopAndGoApplied?: boolean;
  canApplyStopAndGo?: boolean;
  stopAndGoUsed?: boolean;
  stopAndGoStart?: string | null;
  stopAndGoEnd?: string | null;
  notes?: string | null;
}

export interface MemberVoucher {
  id: string;
  name?: string | null;
  code?: string | null;
  cost?: number | null;
  remainingAmount?: number | null;
  startDate?: string | null;
  endDate?: string | null;
}

export interface UnassignedNfcTag {
  id?: string;
  tagUid: string;
  detectedAt?: string;
}

export interface DossierProfileData {
  firstRegistrationDate?: string | null;
  mainGoal?: string | null;
  secondaryGoals?: string | null;
  experienceLevel?: string | null;
  initialWeight?: number | null;
  initialHeight?: number | null;
  initialBiaUrl?: string | null;
  initialMeasurements?: string | null;
  initialAssessment?: string | null;
  limitations?: string | null;
  updatedAt?: string | null;
}

export const memberDetailApi = {
  getSubscriptions: (userId: string) =>
    httpClient.get<MemberSubscription[]>(`/api/subscriptions/user/${userId}`),
  createSubscription: (payload: Record<string, unknown>) =>
    httpClient.post<MemberSubscription>('/api/subscriptions', payload),
  updateSubscription: (id: string, payload: Record<string, unknown>) =>
    httpClient.put<MemberSubscription>(`/api/subscriptions/${id}`, payload),
  deleteSubscription: (id: string, deletePayment: boolean) =>
    httpClient.del<void>(`/api/subscriptions/${id}?deletePayment=${deletePayment}`),
  markSubscriptionPaid: (id: string, paid: boolean) =>
    httpClient.patch<MemberSubscription>(`/api/subscriptions/${id}/paid`, { paid }),
  stopAndGo: (id: string, payload: { startDate: string; paymentMethod: string }) =>
    httpClient.post<MemberSubscription>(`/api/subscriptions/${id}/stop-and-go`, payload),

  getReceiptBySubscription: (subId: string) =>
    httpClient.get<{ id: string }>(`/api/receipts/subscription/${subId}`),
  downloadReceiptPdf: (receiptId: string) =>
    httpClient.blob(`/api/receipts/${receiptId}/pdf`),

  getPayments: (userId: string) =>
    httpClient.get<PaymentItem[]>(`/api/payments/user/${userId}`),

  getVouchers: (userId: string) =>
    httpClient.get<MemberVoucher[]>(`/api/users/${userId}/vouchers`),
  createVoucher: (userId: string, payload: Record<string, unknown>) =>
    httpClient.post<MemberVoucher>(`/api/users/${userId}/vouchers`, payload),
  deleteVoucher: (id: string) => httpClient.del<void>(`/api/vouchers/${id}`),

  getAccesses: (userId: string) =>
    httpClient.get<AccessLogItem[]>(`/api/accesses/user/${userId}`),

  getUnassignedNfc: () => httpClient.get<UnassignedNfcTag[]>('/api/nfc/unassigned'),
  assignNfc: (userId: string, tagUid: string) =>
    httpClient.post('/api/nfc/assign', { userId, tagUid }),
  removeNfc: (userId: string) => httpClient.del<void>(`/api/nfc/user/${userId}`),

  // Dossier extras
  saveProfile: (userId: string, formData: FormData) =>
    httpClient.post<DossierProfileData>(`/api/users/${userId}/dossier/profile`, formData),
  addProgress: (userId: string, formData: FormData) =>
    httpClient.post(`/api/users/${userId}/dossier/progress`, formData),
  updateProgress: (userId: string, id: string, formData: FormData) =>
    httpClient.put(`/api/users/${userId}/dossier/progress/${id}`, formData),
  deleteProgress: (userId: string, id: string) =>
    httpClient.del<void>(`/api/users/${userId}/dossier/progress/${id}`),
  addProgram: (userId: string, formData: FormData) =>
    httpClient.post(`/api/users/${userId}/dossier/programs`, formData),
  deleteProgram: (userId: string, id: string) =>
    httpClient.del<void>(`/api/users/${userId}/dossier/programs/${id}`),
  uploadDossierDocument: (userId: string, formData: FormData) =>
    httpClient.post(`/api/users/${userId}/dossier/documents`, formData),
  deleteDossierDocument: (userId: string, id: string) =>
    httpClient.del<void>(`/api/users/${userId}/dossier/documents/${id}`),
  downloadDossierPdfWithParams: (userId: string, query: string) =>
    httpClient.blob(`/api/users/${userId}/dossier/pdf?${query}`),
};
