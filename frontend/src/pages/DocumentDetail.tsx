import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { documentsApi } from '../api/documents';
import { workflowApi } from '../api/workflow';
import { Spinner } from '../components/common/Spinner';
import { StatusBadge } from '../components/common/Badge';
import { SignerForm } from '../components/signers/SignerForm';
import { SignerList } from '../components/signers/SignerList';
import { FieldPlacer } from '../components/fields/FieldPlacer';
import { StatusTimeline } from '../components/workflow/StatusTimeline';
import type { Document, Signer, SignatureField, AuditLog } from '../types';

type Tab = 'preview' | 'signers' | 'fields' | 'history';

export function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<Document | null>(null);
  const [signers, setSigners] = useState<Signer[]>([]);
  const [fields, setFields] = useState<SignatureField[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('preview');
  const [workflowLoading, setWorkflowLoading] = useState(false);

  const fetch = useCallback(async () => {
    if (!id) return;
    const [d, s, f, l] = await Promise.all([
      documentsApi.get(id),
      documentsApi.listSigners(id),
      documentsApi.listFields(id),
      documentsApi.getAuditLogs(id),
    ]);
    setDoc(d);
    setSigners(s);
    setFields(f);
    setLogs(l);
    setLoading(false);
  }, [id]);

  useEffect(() => { fetch(); }, [fetch]);

  const handleSendWorkflow = async () => {
    if (!doc) return;
    if (!confirm('Send signing invitations to all signers?')) return;
    setWorkflowLoading(true);
    try {
      await workflowApi.send(doc.id);
      await fetch();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to start workflow');
    } finally {
      setWorkflowLoading(false);
    }
  };

  const handleCancelWorkflow = async () => {
    if (!doc) return;
    if (!confirm('Cancel this signing workflow?')) return;
    await workflowApi.cancel(doc.id);
    await fetch();
  };

  if (loading) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }

  if (!doc) {
    return <div className="text-center py-20 text-gray-500">Document not found. <Link to="/" className="text-blue-600">Go back</Link></div>;
  }

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'preview', label: 'Preview' },
    { key: 'signers', label: 'Signers', count: signers.length },
    { key: 'fields',  label: 'Fields',  count: fields.length },
    { key: 'history', label: 'History', count: logs.length },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link to="/" className="hover:text-gray-700">Dashboard</Link>
        <span>/</span>
        <span className="text-gray-900 truncate">{doc.title}</span>
      </nav>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-gray-900">{doc.title}</h1>
            <StatusBadge status={doc.status} />
          </div>
          <p className="text-sm text-gray-500 mt-1">{doc.filename} · {doc.pageCount} pages</p>
        </div>

        <div className="flex gap-2 flex-shrink-0">
          {doc.status === 'completed' && (
            <a href={`/api/documents/${doc.id}/download/signed`} className="btn-secondary text-sm">
              Download Signed Document
            </a>
          )}
          {['draft', 'pending'].includes(doc.status) && signers.length > 0 && (
            <button onClick={handleSendWorkflow} disabled={workflowLoading} className="btn-primary text-sm">
              {workflowLoading ? 'Sending...' : 'Send for Signatures'}
            </button>
          )}
          {['pending', 'in_progress'].includes(doc.status) && (
            <button onClick={handleCancelWorkflow} className="btn-danger text-sm">
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {signers.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
            <span>{signers.filter(s => s.status === 'signed').length} of {signers.length} signed</span>
            <span>{Math.round((signers.filter(s => s.status === 'signed').length / signers.length) * 100)}%</span>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full transition-all"
              style={{ width: `${(signers.filter(s => s.status === 'signed').length / signers.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-6">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${
              tab === t.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
            {t.count !== undefined && t.count > 0 && (
              <span className="ml-1.5 bg-gray-100 text-gray-600 text-xs rounded-full px-1.5 py-0.5">
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'preview' && (
        <div className="flex justify-center">
          {doc.filename.match(/\.(pptx?|ppt)$/i) ? (
            /* PowerPoint — can't preview, show download */
            <div className="card p-10 text-center space-y-4 w-full max-w-md">
              <span className="text-6xl">📊</span>
              <p className="text-gray-600">PowerPoint preview is not supported in the browser.</p>
              <a href={`/api/documents/${doc.id}/download`} className="btn-primary inline-block">
                Download to View
              </a>
            </div>
          ) : (
            /* All other types — PDF, images, DOCX, XLSX, TXT via unified /preview endpoint */
            <iframe
              src={`/api/documents/${doc.id}/preview`}
              className="w-full rounded-xl border border-gray-200 shadow-sm bg-white"
              style={{ height: '85vh' }}
              title={doc.title}
            />
          )}
        </div>
      )}

      {tab === 'signers' && (
        <div className="grid md:grid-cols-2 gap-6">
          <div className="card p-5">
            <h3 className="font-semibold text-gray-900 mb-4">Add Signer</h3>
            <SignerForm documentId={doc.id} onAdded={fetch} />
          </div>
          <div className="card p-5">
            <h3 className="font-semibold text-gray-900 mb-4">Signers</h3>
            <SignerList
              documentId={doc.id}
              signers={signers}
              onRefresh={fetch}
              canManage={['draft', 'pending'].includes(doc.status)}
            />
          </div>
        </div>
      )}

      {tab === 'fields' && (
        <FieldPlacer
          documentId={doc.id}
          filename={doc.filename}
          pageCount={doc.pageCount ?? 1}
          signers={signers}
          fields={fields}
          onRefresh={fetch}
        />
      )}

      {tab === 'history' && (
        <div className="card p-5 max-w-2xl">
          <h3 className="font-semibold text-gray-900 mb-4">Audit Trail</h3>
          <StatusTimeline logs={logs} />
        </div>
      )}
    </div>
  );
}
