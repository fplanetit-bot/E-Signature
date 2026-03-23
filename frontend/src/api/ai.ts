import client from './client';
import type { AiAnalysis, DetectedField, SignatureField } from '../types';

export const aiApi = {
  analyze: (documentId: string) =>
    client.post<AiAnalysis>(`/ai/analyze/${documentId}`).then((r) => r.data),

  detectFields: (documentId: string, options?: { signerId?: string; autoCreate?: boolean }) =>
    client
      .post<{ detected: DetectedField[]; created?: SignatureField[] }>(`/ai/detect-fields/${documentId}`, options)
      .then((r) => r.data),

  suggestWorkflow: (documentId: string) =>
    client.post<{ type: string; reason: string; estimatedCompletionDays: number }>(`/ai/suggest-workflow/${documentId}`).then((r) => r.data),

  chat: (documentId: string, question: string) =>
    client.post<{ answer: string }>('/ai/chat', { documentId, question }).then((r) => r.data),
};
