import React from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { StatusBadge } from '../common/Badge';
import type { Document } from '../../types';

interface Props {
  doc: Document;
  onDelete: (id: string) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentCard({ doc, onDelete }: Props) {
  const navigate = useNavigate();

  return (
    <div
      className="card p-5 hover:shadow-md transition-shadow cursor-pointer"
      onClick={() => navigate(`/documents/${doc.id}`)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="p-2 bg-red-50 rounded-lg flex-shrink-0">
            <svg className="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 truncate">{doc.title}</h3>
            <p className="text-sm text-gray-500 truncate">{doc.filename}</p>
            <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
              <span>{formatSize(doc.filesize)}</span>
              {doc.pageCount && <span>{doc.pageCount} pages</span>}
              <span>{format(new Date(doc.createdAt), 'MMM d, yyyy')}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2 flex-shrink-0">
          <StatusBadge status={doc.status} />
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(doc.id); }}
            className="text-gray-400 hover:text-red-500 transition-colors p-1"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      </div>

      {doc.aiAnalysis && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full">
              AI: {doc.aiAnalysis.documentType}
            </span>
            {doc.aiAnalysis.riskFlags.length > 0 && (
              <span className="text-xs font-medium text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                {doc.aiAnalysis.riskFlags.length} risk{doc.aiAnalysis.riskFlags.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
