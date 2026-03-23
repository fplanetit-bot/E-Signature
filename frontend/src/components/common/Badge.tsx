import React from 'react';
import type { DocumentStatus, SignerStatus } from '../../types';

const statusConfig: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-gray-100 text-gray-700' },
  pending: { label: 'Pending', className: 'bg-yellow-100 text-yellow-700' },
  in_progress: { label: 'In Progress', className: 'bg-blue-100 text-blue-700' },
  completed: { label: 'Completed', className: 'bg-green-100 text-green-700' },
  rejected: { label: 'Rejected', className: 'bg-red-100 text-red-700' },
  expired: { label: 'Expired', className: 'bg-gray-100 text-gray-500' },
  invited: { label: 'Invited', className: 'bg-purple-100 text-purple-700' },
  viewed: { label: 'Viewed', className: 'bg-indigo-100 text-indigo-700' },
  signed: { label: 'Signed', className: 'bg-green-100 text-green-700' },
};

interface Props {
  status: DocumentStatus | SignerStatus | string;
}

export function StatusBadge({ status }: Props) {
  const config = statusConfig[status] ?? { label: status, className: 'bg-gray-100 text-gray-700' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}
