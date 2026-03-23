import client from './client';
import type { Document, Signer, SignatureField } from '../types';

export const signApi = {
  getSigningData: (token: string) =>
    client.get<{ signer: Signer; document: Document; fields: SignatureField[] }>(`/sign/${token}`).then((r) => r.data),

  recordView: (token: string) =>
    client.post(`/sign/${token}/view`).then((r) => r.data),

  submit: (
    token: string,
    signatures: { fieldId: string; dataUrl: string; type: string; fontFamily?: string; value?: string }[]
  ) =>
    client.post(`/sign/${token}/submit`, { signatures }).then((r) => r.data),

  reject: (token: string, reason?: string) =>
    client.post(`/sign/${token}/reject`, { reason }).then((r) => r.data),
};
