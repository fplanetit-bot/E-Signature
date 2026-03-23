import React, { useState } from 'react';
import { documentsApi } from '../../api/documents';
import type { FieldType, Signer } from '../../types';

interface Props {
  documentId: string;
  pageCount: number;
  signers: Signer[];
  onAdded: () => void;
}

const FIELD_OPTIONS: { value: FieldType; label: string; icon: string; description: string }[] = [
  { value: 'signature', label: 'Signature',  icon: '✍️', description: 'Handwritten or drawn signature' },
  { value: 'initials',  label: 'Initials',   icon: '🔤', description: 'Initials only' },
  { value: 'text',      label: 'Full Name',  icon: '👤', description: 'Typed full name' },
  { value: 'date',      label: 'Date',       icon: '📅', description: 'Date of signing' },
  { value: 'text',      label: 'Notes',      icon: '📝', description: 'Free text / notes' },
  { value: 'checkbox',  label: 'Checkbox',   icon: '☑️', description: 'Agree / acknowledge' },
];

// Deduplicated for FieldType selector — we track label separately
const UNIQUE_FIELDS = [
  { value: 'signature' as FieldType, label: 'Signature',  icon: '✍️' },
  { value: 'initials'  as FieldType, label: 'Initials',   icon: '🔤' },
  { value: 'text'      as FieldType, label: 'Full Name',  icon: '👤' },
  { value: 'date'      as FieldType, label: 'Date',       icon: '📅' },
  { value: 'text'      as FieldType, label: 'Notes',      icon: '📝' },
  { value: 'checkbox'  as FieldType, label: 'Checkbox',   icon: '☑️' },
];

export function AddFieldForm({ documentId, pageCount, signers, onAdded }: Props) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [page, setPage] = useState(1);
  const [signerId, setSignerId] = useState('');
  const [required, setRequired] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSelect = (idx: number) => {
    setSelectedIdx(idx);
    setLabel(UNIQUE_FIELDS[idx].label);
    setError('');
  };

  const handleAdd = async () => {
    if (selectedIdx === null) { setError('Please select a field type'); return; }
    setLoading(true);
    setError('');
    try {
      const field = UNIQUE_FIELDS[selectedIdx];
      await documentsApi.createField(documentId, {
        fieldType: field.value,
        label: label || field.label,
        page,
        x: 10,
        y: 80,
        width: field.value === 'checkbox' ? 5 : 30,
        height: field.value === 'checkbox' ? 5 : 6,
        required,
        signerId: signerId || undefined,
        aiDetected: false,
      });
      // Reset
      setSelectedIdx(null);
      setLabel('');
      setPage(1);
      setSignerId('');
      setRequired(true);
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add field');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Field Type Grid */}
      <div>
        <p className="label mb-2">Field Type *</p>
        <div className="grid grid-cols-3 gap-2">
          {UNIQUE_FIELDS.map((f, idx) => (
            <button
              key={`${f.value}-${idx}`}
              type="button"
              onClick={() => handleSelect(idx)}
              className={`flex flex-col items-center gap-1 p-3 rounded-xl border-2 transition-all text-center ${
                selectedIdx === idx
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <span className="text-2xl">{f.icon}</span>
              <span className={`text-xs font-medium ${selectedIdx === idx ? 'text-blue-700' : 'text-gray-700'}`}>
                {f.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {selectedIdx !== null && (
        <>
          {/* Label */}
          <div>
            <label className="label">Field Label</label>
            <input
              type="text"
              className="input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Customer Signature"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Page */}
            <div>
              <label className="label">Page</label>
              <select
                className="input"
                value={page}
                onChange={(e) => setPage(Number(e.target.value))}
              >
                {Array.from({ length: Math.max(pageCount, 1) }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Page {i + 1}</option>
                ))}
              </select>
            </div>

            {/* Assign to Signer */}
            <div>
              <label className="label">Assign to Signer</label>
              <select
                className="input"
                value={signerId}
                onChange={(e) => setSignerId(e.target.value)}
              >
                <option value="">— Any signer —</option>
                {signers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Required / Optional */}
          <div>
            <p className="label mb-2">Requirement</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setRequired(true)}
                className={`flex-1 py-2 rounded-lg border-2 text-sm font-medium transition-all ${
                  required
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                }`}
              >
                ✅ Required
              </button>
              <button
                type="button"
                onClick={() => setRequired(false)}
                className={`flex-1 py-2 rounded-lg border-2 text-sm font-medium transition-all ${
                  !required
                    ? 'border-purple-600 bg-purple-50 text-purple-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                }`}
              >
                ☁️ Optional
              </button>
            </div>
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}

          <button
            type="button"
            onClick={handleAdd}
            disabled={loading}
            className="btn-primary w-full"
          >
            {loading ? 'Adding...' : `Add ${label || UNIQUE_FIELDS[selectedIdx].label} Field`}
          </button>
        </>
      )}
    </div>
  );
}
