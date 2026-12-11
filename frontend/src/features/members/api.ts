import { httpClient } from '@core/api/httpClient';
import type { ClientDossier, Member, MemberRequest, PageResponse } from './types';

export interface ListMembersParams {
  search?: string;
  status?: string;
  withoutNfc?: boolean;
  page?: number;
  size?: number;
}

export const membersApi = {
  list: (params: ListMembersParams = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.status) q.set('status', params.status);
    if (params.withoutNfc !== undefined) q.set('withoutNfc', String(params.withoutNfc));
    q.set('page', String(params.page ?? 0));
    q.set('size', String(params.size ?? 15));
    return httpClient.get<PageResponse<Member>>(`/api/users?${q.toString()}`);
  },

  getById: (id: string) => httpClient.get<Member>(`/api/users/${id}`),
  create: (payload: MemberRequest) => httpClient.post<Member>('/api/users', payload),
  update: (id: string, payload: MemberRequest) => httpClient.put<Member>(`/api/users/${id}`, payload),
  remove: (id: string) => httpClient.del<void>(`/api/users/${id}`),

  importCsv: (file: File, dryRun = true) => {
    const fd = new FormData();
    fd.append('file', file);
    return httpClient.post<{
      totalRows: number;
      importedCount: number;
      skippedCount: number;
      errors: string[];
    }>(`/api/users/import?dryRun=${dryRun}`, fd);
  },

  uploadCertificate: (id: string, data: { issuedDate?: string; expiryDate: string; file?: File }) => {
    const fd = new FormData();
    if (data.issuedDate) fd.append('issuedDate', data.issuedDate);
    fd.append('expiryDate', data.expiryDate);
    if (data.file) fd.append('file', data.file);
    return httpClient.post<Member>(`/api/users/${id}/certificate`, fd);
  },

  uploadAvatar: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return httpClient.post<Member>(`/api/users/${id}/avatar`, fd);
  },

  uploadDocuments: (id: string, docFront?: File, docBack?: File) => {
    const fd = new FormData();
    if (docFront) fd.append('docFront', docFront);
    if (docBack) fd.append('docBack', docBack);
    return httpClient.post<Member>(`/api/users/${id}/documents`, fd);
  },

  sendWelcomeEmail: (id: string) => httpClient.post<void>(`/api/emails/welcome/${id}`),

  downloadSheetPdf: (id: string) => httpClient.blob(`/api/users/${id}/sheet/pdf`),
  downloadGdprExport: (id: string) => httpClient.blob(`/api/users/${id}/export`),

  // Dossier
  getDossier: (userId: string) => httpClient.get<ClientDossier>(`/api/users/${userId}/dossier`),
  downloadDossierPdf: (userId: string) => httpClient.blob(`/api/users/${userId}/dossier/pdf`),
  addDossierNote: (userId: string, content: string) =>
    httpClient.post(`/api/users/${userId}/dossier/notes`, { content }),
  deleteDossierNote: (userId: string, noteId: string) =>
    httpClient.del(`/api/users/${userId}/dossier/notes/${noteId}`),
  addDossierField: (userId: string, payload: { fieldName: string; fieldValue: string; valueType?: string }) =>
    httpClient.post(`/api/users/${userId}/dossier/fields`, payload),
  deleteDossierField: (userId: string, fieldId: string) =>
    httpClient.del(`/api/users/${userId}/dossier/fields/${fieldId}`),
};
