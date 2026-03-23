import React, { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { documentsApi } from '../../api/documents';

interface Props {
  onUploaded: (docId: string) => void;
}

const ACCEPTED_TYPES = {
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'text/plain': ['.txt'],
};

const FILE_ICONS: Record<string, string> = {
  pdf: '📄', doc: '📝', docx: '📝', xls: '📊', xlsx: '📊',
  ppt: '📋', pptx: '📋', png: '🖼️', jpg: '🖼️', jpeg: '🖼️',
  webp: '🖼️', txt: '📃',
};

function getExt(filename: string): string {
  return filename.split('.').pop()?.toLowerCase() ?? '';
}

export function FileUploader({ onUploaded }: Props) {
  const [title, setTitle] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: ACCEPTED_TYPES,
    maxFiles: 1,
    onDrop: (accepted) => {
      if (accepted[0]) {
        setFile(accepted[0]);
        if (!title) setTitle(accepted[0].name.replace(/\.[^.]+$/, ''));
      }
    },
    onDropRejected: () => setError('Unsupported file type or file too large (max 50MB)'),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !ownerEmail) return;
    setLoading(true);
    setError('');
    try {
      const doc = await documentsApi.upload(file, title || file.name, ownerEmail);
      onUploaded(doc.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setLoading(false);
    }
  };

  const ext = file ? getExt(file.name) : '';
  const icon = FILE_ICONS[ext] ?? '📄';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
          isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
        }`}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center gap-2">
          {file ? (
            <>
              <span className="text-4xl">{icon}</span>
              <p className="text-sm font-medium text-blue-600">{file.name}</p>
              <p className="text-xs text-gray-400">{(file.size / 1024).toFixed(1)} KB</p>
            </>
          ) : (
            <>
              <svg className="w-12 h-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-sm font-medium text-gray-700">
                {isDragActive ? 'Drop file here' : 'Drag & drop or click to browse'}
              </p>
              <p className="text-xs text-gray-500">
                PDF, Word, Excel, PowerPoint, Images, TXT — up to 50MB
              </p>
            </>
          )}
        </div>
      </div>

      <div>
        <label className="label">Document Title</label>
        <input
          type="text"
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Enter document title"
        />
      </div>

      <div>
        <label className="label">Your Email *</label>
        <input
          type="email"
          className="input"
          value={ownerEmail}
          onChange={(e) => setOwnerEmail(e.target.value)}
          placeholder="your@email.com"
          required
        />
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}

      <button
        type="submit"
        disabled={!file || !ownerEmail || loading}
        className="btn-primary w-full"
      >
        {loading ? 'Uploading...' : 'Upload Document'}
      </button>
    </form>
  );
}
