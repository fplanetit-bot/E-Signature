import client from './client';
import type { WorkflowStatus } from '../types';

export const workflowApi = {
  send: (documentId: string) =>
    client.post(`/workflow/${documentId}/send`).then((r) => r.data),

  cancel: (documentId: string) =>
    client.post(`/workflow/${documentId}/cancel`).then((r) => r.data),

  status: (documentId: string) =>
    client.get<WorkflowStatus>(`/workflow/${documentId}/status`).then((r) => r.data),
};
