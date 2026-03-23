import React, { useState } from 'react';
import { documentsApi } from '../../api/documents';

interface Props {
  documentId: string;
  onAdded: () => void;
}

export function SignerForm({ documentId, onAdded }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orderIndex, setOrderIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await documentsApi.addSigner(documentId, { name, email, orderIndex, message: message || undefined });
      setName(''); setEmail(''); setMessage(''); setOrderIndex(0);
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add signer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Name *</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" required />
        </div>
        <div>
          <label className="label">Email *</label>
          <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" required />
        </div>
      </div>
      <div>
        <label className="label">Signing Order (0 = parallel)</label>
        <input
          type="number"
          className="input"
          value={orderIndex}
          onChange={(e) => setOrderIndex(Number(e.target.value))}
          min={0}
        />
      </div>
      <div>
        <label className="label">Custom Message (optional)</label>
        <textarea className="input resize-none" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message for this signer..." />
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <button type="submit" disabled={loading} className="btn-primary w-full">
        {loading ? 'Adding...' : 'Add Signer'}
      </button>
    </form>
  );
}
