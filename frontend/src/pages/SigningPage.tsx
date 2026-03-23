import { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { signApi } from '../api/sign';
import { SignatureModal } from '../components/signature/SignatureModal';
import { TextFieldModal } from '../components/signature/TextFieldModal';
import { Spinner } from '../components/common/Spinner';
import type { Document, SignatureField } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

interface SignatureEntry {
  fieldId: string;
  dataUrl: string;
  type: 'drawn' | 'typed' | 'uploaded';
  fontFamily?: string;
  fontSize?: number;
  value?: string;
}

function getFileMode(filename: string): 'pdf' | 'image' | 'office' {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'image';
  return 'office';
}

function PdfPage({
  pdfDoc,
  pageNum,
  fields,
  signatures,
  onFieldClick,
}: {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNum: number;
  fields: SignatureField[];
  signatures: Record<string, SignatureEntry>;
  onFieldClick: (field: SignatureField) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    let renderTask: pdfjsLib.RenderTask | null = null;
    pdfDoc.getPage(pageNum).then((page) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cw = containerRef.current?.clientWidth ?? 700;
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min((cw - 2) / vp0.width, 2);
      const viewport = page.getViewport({ scale });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d')!;
      renderTask = page.render({ canvasContext: ctx, viewport });
      renderTask.promise.then(() => {
        setDims({ width: viewport.width, height: viewport.height });
      }).catch(() => {});
    });
    return () => { renderTask?.cancel(); };
  }, [pdfDoc, pageNum]);

  return (
    <div ref={containerRef} className="relative shadow-md" style={{ width: '100%' }}>
      <canvas ref={canvasRef} className="block" style={{ maxWidth: '100%' }} />
      {dims && fields.filter(f => f.page === pageNum).map((field) => {
        const signed = signatures[field.id];
        return (
          <div
            key={field.id}
            onClick={() => onFieldClick(field)}
            style={{
              position: 'absolute',
              left: `${field.x}%`,
              top: `${field.y}%`,
              width: `${field.width}%`,
              height: `${field.height}%`,
              cursor: 'pointer',
            }}
            className={`border-2 rounded flex items-center justify-center text-xs font-medium transition-colors ${
              signed
                ? 'border-green-500 bg-green-50'
                : 'border-blue-500 bg-blue-50/80 hover:bg-blue-100/80'
            }`}
          >
            {signed ? (
              signed.dataUrl ? (
                <img src={signed.dataUrl} alt="Signature" className="max-h-full max-w-full object-contain" />
              ) : (
                <span style={{ fontFamily: signed.fontFamily, fontSize: signed.fontSize, color: '#1e3a8a' }}>
                  {signed.value}
                </span>
              )
            ) : (
              <span className="text-blue-700 text-xs">{field.label || field.fieldType}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function SigningPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [doc, setDoc] = useState<Document | null>(null);
  const [fields, setFields] = useState<SignatureField[]>([]);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [signatures, setSignatures] = useState<Record<string, SignatureEntry>>({});
  const [activeField, setActiveField] = useState<SignatureField | null>(null);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [docHeight, setDocHeight] = useState(2000);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!token) return;
    signApi.getSigningData(token).then(({ document, fields }) => {
      setDoc(document);
      setFields(fields);
      setLoading(false);
      signApi.recordView(token);

      const mode = getFileMode(document.filename);
      if (mode === 'pdf') {
        fetch(`/api/documents/${document.id}/file`)
          .then(r => r.arrayBuffer())
          .then(buf => pdfjsLib.getDocument({ data: buf }).promise)
          .then(pdf => {
            setPdfDoc(pdf);
            setNumPages(pdf.numPages);
          })
          .catch(() => setError('Failed to load PDF file'));
      }
      // image/office modes render directly via src/href — no fetch needed
    }).catch((err) => {
      setError(err.message);
      setLoading(false);
    });
  }, [token]);

  const handleFieldClick = (field: SignatureField) => {
    setActiveField(field);
    // text, date, initials → TextFieldModal (font + size picker)
    // signature only → SignatureModal (draw / type / upload)
    if (field.fieldType === 'signature') {
      setSigModalOpen(true);
    } else {
      setTextModalOpen(true);
    }
  };

  const handleTextSaved = (value: string, fontFamily: string, fontSize: number) => {
    if (!activeField) return;
    setSignatures(prev => ({ ...prev, [activeField.id]: { fieldId: activeField.id, dataUrl: '', type: 'typed', value, fontFamily, fontSize } }));
    setActiveField(null);
  };

  const handleSignatureSaved = (dataUrl: string, type: 'drawn' | 'typed' | 'uploaded', fontFamily?: string, fontSize?: number) => {
    if (!activeField) return;
    setSignatures(prev => ({ ...prev, [activeField.id]: { fieldId: activeField.id, dataUrl, type, fontFamily, fontSize } }));
    setActiveField(null);
  };

  const handleSubmit = async () => {
    if (!token) return;
    const requiredUnsigned = fields.filter(f => f.required && !signatures[f.id]);
    if (requiredUnsigned.length > 0) {
      alert(`Please complete all required fields (${requiredUnsigned.length} remaining)`);
      return;
    }
    setSubmitting(true);
    try {
      await signApi.submit(token, Object.values(signatures));
      setDone(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!token) return;
    await signApi.reject(token, rejectReason);
    setDone(true);
    setRejecting(false);
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <div className="text-5xl">⚠️</div>
        <h1 className="text-xl font-bold text-gray-900">Unable to load document</h1>
        <p className="text-gray-600">{error}</p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <div className="text-5xl">{rejecting ? '❌' : '✅'}</div>
        <h1 className="text-xl font-bold text-gray-900">
          {rejecting ? 'Document Rejected' : 'Document Signed Successfully'}
        </h1>
        <p className="text-gray-600">
          {rejecting
            ? 'You have rejected this signing request.'
            : 'Thank you! The document owner has been notified.'}
        </p>
      </div>
    );
  }

  const signedCount = fields.filter(f => signatures[f.id]).length;
  const allSigned = fields.filter(f => f.required && !signatures[f.id]).length === 0;
  const fileMode = doc ? getFileMode(doc.filename) : 'pdf';

  // Field overlay used in image/office modes
  const renderFieldOverlay = (field: SignatureField) => {
    const signed = signatures[field.id];
    return (
      <div
        key={field.id}
        onClick={() => handleFieldClick(field)}
        style={{
          position: 'absolute',
          left: `${field.x}%`,
          top: `${field.y}%`,
          width: `${field.width}%`,
          height: `${field.height}%`,
          cursor: 'pointer',
          zIndex: 10,
        }}
        className={`border-2 rounded flex items-center justify-center text-xs font-medium transition-colors ${
          signed
            ? 'border-green-500 bg-green-50'
            : 'border-blue-500 bg-blue-50/80 hover:bg-blue-100/80'
        }`}
      >
        {signed ? (
          signed.dataUrl ? (
            <img src={signed.dataUrl} alt="Signature" className="max-h-full max-w-full object-contain" />
          ) : (
            <span style={{ fontFamily: signed.fontFamily, fontSize: signed.fontSize, color: '#1e3a8a' }}>
              {signed.value}
            </span>
          )
        ) : (
          <span className="text-blue-700 text-xs">{field.label || field.fieldType}</span>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top bar */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div>
            <h1 className="font-semibold text-gray-900 truncate">{doc?.title}</h1>
            <p className="text-sm text-gray-500">Please review and sign</p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="text-sm text-gray-600">{signedCount}/{fields.length} fields</span>
            <button
              onClick={() => setRejecting(true)}
              className="btn-secondary text-sm text-red-600 border-red-300 hover:bg-red-50"
            >
              Reject
            </button>
            <button
              onClick={handleSubmit}
              disabled={!allSigned || submitting}
              className="btn-primary text-sm"
            >
              {submitting ? 'Submitting...' : 'Submit Signature'}
            </button>
          </div>
        </div>
      </div>

      {/* Reject modal */}
      {rejecting && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                  <svg className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Reject Document</h2>
                  <p className="text-sm text-gray-500">This will notify the document owner.</p>
                </div>
              </div>
            </div>
            <div className="p-6">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason for rejection <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <textarea
                className="input resize-none w-full"
                rows={4}
                placeholder="Describe why you are rejecting this document…"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                autoFocus
              />
              <p className="text-xs text-gray-400 mt-1">Your comment will be sent to the document owner.</p>
            </div>
            <div className="flex gap-3 px-6 pb-6">
              <button onClick={() => { setRejecting(false); setRejectReason(''); }} className="btn-secondary flex-1">
                Cancel
              </button>
              <button onClick={handleReject} className="btn-danger flex-1">
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document + Fields */}
      <div className="max-w-4xl mx-auto px-4 py-6">

        {/* PDF mode */}
        {fileMode === 'pdf' && (
          !pdfDoc ? (
            <div className="flex justify-center py-20"><Spinner size="lg" /></div>
          ) : (
            <div className="flex flex-col items-center gap-6">
              {Array.from({ length: numPages }, (_, i) => (
                <PdfPage
                  key={i + 1}
                  pdfDoc={pdfDoc}
                  pageNum={i + 1}
                  fields={fields}
                  signatures={signatures}
                  onFieldClick={handleFieldClick}
                />
              ))}
            </div>
          )
        )}

        {/* Image mode */}
        {fileMode === 'image' && doc && (
          <div className="relative shadow-md rounded-xl overflow-hidden bg-white">
            <img
              src={`/api/documents/${doc.id}/file`}
              alt={doc.title}
              className="block w-full select-none"
              draggable={false}
            />
            {fields.map(renderFieldOverlay)}
          </div>
        )}

        {/* Office mode (DOCX, XLSX, etc.) */}
        {fileMode === 'office' && doc && (
          <div
            ref={scrollRef}
            className="rounded-xl shadow-md overflow-hidden bg-white select-none"
            style={{ maxHeight: '82vh', overflowY: 'auto', overflowX: 'hidden' }}
          >
            <div
              className="relative"
              style={{ width: '100%', minHeight: 200 }}
            >
              <iframe
                ref={iframeRef}
                src={`/api/documents/${doc.id}/preview`}
                className="block w-full"
                style={{ height: docHeight, border: 'none', pointerEvents: 'none' }}
                title={doc.title}
                sandbox="allow-same-origin allow-scripts"
                onLoad={() => {
                  try {
                    const h = iframeRef.current?.contentDocument?.documentElement?.scrollHeight;
                    if (h && h > 100) setDocHeight(h + 32);
                  } catch {}
                }}
              />
              {fields.map(renderFieldOverlay)}
            </div>
          </div>
        )}

      </div>

      <SignatureModal
        isOpen={sigModalOpen}
        onClose={() => { setSigModalOpen(false); setActiveField(null); }}
        onSave={handleSignatureSaved}
        title={activeField?.label || `Sign ${activeField?.fieldType}`}
      />

      <TextFieldModal
        isOpen={textModalOpen}
        onClose={() => { setTextModalOpen(false); setActiveField(null); }}
        onSave={handleTextSaved}
        fieldType={(activeField?.fieldType as 'text' | 'date' | 'initials' | 'checkbox') ?? 'text'}
        fieldLabel={activeField?.label}
      />
    </div>
  );
}
