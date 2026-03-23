import React from 'react';
import { format } from 'date-fns';
import type { AuditLog } from '../../types';

const actionLabels: Record<string, { label: string; icon: string }> = {
  document_uploaded: { label: 'Document uploaded', icon: '📄' },
  signer_added: { label: 'Signer added', icon: '👤' },
  invite_sent: { label: 'Invitation sent', icon: '✉️' },
  document_viewed: { label: 'Document viewed', icon: '👁️' },
  document_signed: { label: 'Document signed', icon: '✅' },
  document_completed: { label: 'All signatures collected', icon: '🎉' },
  document_rejected: { label: 'Document rejected', icon: '❌' },
  ai_analysis_run: { label: 'AI analysis completed', icon: '🤖' },
  workflow_started: { label: 'Workflow started', icon: '▶️' },
  workflow_cancelled: { label: 'Workflow cancelled', icon: '⛔' },
};

interface Props {
  logs: AuditLog[];
}

export function StatusTimeline({ logs }: Props) {
  if (logs.length === 0) {
    return <p className="text-sm text-gray-500 text-center py-4">No activity yet.</p>;
  }

  return (
    <div className="space-y-3">
      {logs.map((log) => {
        const config = actionLabels[log.action] ?? { label: log.action, icon: '•' };
        return (
          <div key={log.id} className="flex gap-3">
            <div className="text-lg w-6 text-center flex-shrink-0">{config.icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-800">{config.label}</p>
              {log.metadata && Object.keys(log.metadata).length > 0 && (
                <p className="text-xs text-gray-500 truncate">
                  {Object.entries(log.metadata)
                    .filter(([k]) => !['signerId'].includes(k))
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(', ')}
                </p>
              )}
              <p className="text-xs text-gray-400">
                {format(new Date(log.createdAt), 'MMM d, h:mm a')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
