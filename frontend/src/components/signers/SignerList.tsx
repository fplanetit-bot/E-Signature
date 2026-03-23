import { StatusBadge } from '../common/Badge';
import { documentsApi } from '../../api/documents';
import type { Signer } from '../../types';
import { format } from 'date-fns';

interface Props {
  documentId: string;
  signers: Signer[];
  onRefresh: () => void;
  canManage?: boolean;
}

export function SignerList({ documentId, signers, onRefresh, canManage = true }: Props) {
  const handleDelete = async (signerId: string) => {
    if (!confirm('Remove this signer?')) return;
    await documentsApi.deleteSigner(documentId, signerId);
    onRefresh();
  };

  const handleInvite = async (signerId: string) => {
    try {
      await documentsApi.inviteSigner(documentId, signerId);
      alert('Invitation sent!');
      onRefresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to send invitation');
    }
  };

  if (signers.length === 0) {
    return <p className="text-sm text-gray-500 text-center py-4">No signers added yet.</p>;
  }

  return (
    <div className="space-y-2">
      {signers.map((signer, i) => (
        <div key={signer.id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-medium flex-shrink-0">
            {signer.orderIndex > 0 ? signer.orderIndex : i + 1}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900">{signer.name}</p>
            <p className="text-xs text-gray-500">{signer.email}</p>
            {signer.signedAt && (
              <p className="text-xs text-green-600">Signed {format(new Date(signer.signedAt), 'MMM d, h:mm a')}</p>
            )}
            {signer.status === 'rejected' && signer.rejectedAt && (
              <p className="text-xs text-red-500">Rejected {format(new Date(signer.rejectedAt), 'MMM d, h:mm a')}</p>
            )}
            {signer.status === 'rejected' && signer.rejectionReason && (
              <p className="text-xs text-red-400 mt-0.5 italic">"{signer.rejectionReason}"</p>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <StatusBadge status={signer.status} />
            {signer.token && signer.status !== 'signed' && (
              <button
                onClick={() => {
                  const url = `${window.location.origin}/sign/${signer.token}`;
                  navigator.clipboard.writeText(url).then(() => alert('Signing link copied to clipboard!'));
                }}
                title="Copy signing link"
                className="text-xs text-purple-600 hover:underline flex items-center gap-1"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                Copy Link
              </button>
            )}
            {canManage && (
              <>
                {signer.status === 'pending' && (
                  <button onClick={() => handleInvite(signer.id)} className="text-xs text-blue-600 hover:underline">
                    Invite
                  </button>
                )}
                {signer.status !== 'signed' && (
                  <button onClick={() => handleDelete(signer.id)} className="text-gray-400 hover:text-red-500">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
