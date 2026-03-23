import client from './client';
import type { Document, Signer, SignatureField, AuditLog } from '../types';

export const documentsApi = {
  list: (params?: { status?: string; ownerEmail?: string }) =>
    client.get<Document[]>('/documents', { params }).then((r) => r.data),

  get: (id: string) =>
    client.get<Document>(`/documents/${id}`).then((r) => r.data),

  upload: (file: File, title: string, ownerEmail: string) => {
    const form = new FormData();
    form.append('file', file);
    form.append('title', title);
    form.append('ownerEmail', ownerEmail);
    return client.post<Document>('/documents/upload', form).then((r) => r.data);
  },

  update: (id: string, data: Partial<Document>) =>
    client.patch<Document>(`/documents/${id}`, data).then((r) => r.data),

  delete: (id: string) =>
    client.delete(`/documents/${id}`),

  getAuditLogs: (id: string) =>
    client.get<AuditLog[]>(`/documents/${id}/audit`).then((r) => r.data),

  getFileUrl: (id: string) => `/api/documents/${id}/file`,

  // Signers
  listSigners: (id: string) =>
    client.get<Signer[]>(`/documents/${id}/signers`).then((r) => r.data),

  addSigner: (id: string, data: { name: string; email: string; orderIndex?: number; message?: string }) =>
    client.post<Signer>(`/documents/${id}/signers`, data).then((r) => r.data),

  updateSigner: (id: string, signerId: string, data: Partial<Signer>) =>
    client.patch<Signer>(`/documents/${id}/signers/${signerId}`, data).then((r) => r.data),

  deleteSigner: (id: string, signerId: string) =>
    client.delete(`/documents/${id}/signers/${signerId}`),

  inviteSigner: (id: string, signerId: string) =>
    client.post(`/documents/${id}/signers/${signerId}/invite`).then((r) => r.data),

  // Fields
  listFields: (id: string) =>
    client.get<SignatureField[]>(`/documents/${id}/fields`).then((r) => r.data),

  createField: (id: string, data: Partial<SignatureField>) =>
    client.post<SignatureField>(`/documents/${id}/fields`, data).then((r) => r.data),

  updateField: (id: string, fieldId: string, data: Partial<SignatureField>) =>
    client.patch<SignatureField>(`/documents/${id}/fields/${fieldId}`, data).then((r) => r.data),

  deleteField: (id: string, fieldId: string) =>
    client.delete(`/documents/${id}/fields/${fieldId}`),

  bulkCreateFields: (id: string, fields: Partial<SignatureField>[], signerId?: string) =>
    client.post<SignatureField[]>(`/documents/${id}/fields/bulk`, { fields, signerId }).then((r) => r.data),
};
