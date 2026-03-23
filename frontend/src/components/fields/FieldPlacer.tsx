import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { documentsApi } from '../../api/documents';
import type { FieldType, SignatureField, Signer } from '../../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

const FIELD_TYPES: {
  value: FieldType; label: string; icon: string;
  color: string; defaultLabel: string;
}[] = [
  { value: 'signature', label: 'Signature', icon: '✍️', color: 'border-blue-500 bg-blue-50 text-blue-700',      defaultLabel: 'Signature' },
  { value: 'initials',  label: 'Initials',  icon: '🔤', color: 'border-purple-500 bg-purple-50 text-purple-700', defaultLabel: 'Initials'  },
  { value: 'text',      label: 'Full Name', icon: '👤', color: 'border-yellow-500 bg-yellow-50 text-yellow-700', defaultLabel: 'Full Name' },
  { value: 'date',      label: 'Date',      icon: '📅', color: 'border-green-500 bg-green-50 text-green-700',    defaultLabel: 'Date'      },
  { value: 'text',      label: 'Notes',     icon: '📝', color: 'border-orange-500 bg-orange-50 text-orange-700', defaultLabel: 'Notes'     },
  { value: 'checkbox',  label: 'Checkbox',  icon: '☑️', color: 'border-gray-500 bg-gray-50 text-gray-700',      defaultLabel: 'Agree'     },
];

// Per-signer color palette (border, bg, text, dot)
const SIGNER_COLORS = [
  { border: '#3b82f6', bg: 'rgba(59,130,246,0.15)',  text: '#1d4ed8', dot: 'bg-blue-500',   label: 'Blue'   },
  { border: '#22c55e', bg: 'rgba(34,197,94,0.15)',   text: '#15803d', dot: 'bg-green-500',  label: 'Green'  },
  { border: '#f97316', bg: 'rgba(249,115,22,0.15)',  text: '#c2410c', dot: 'bg-orange-500', label: 'Orange' },
  { border: '#a855f7', bg: 'rgba(168,85,247,0.15)',  text: '#7e22ce', dot: 'bg-purple-500', label: 'Purple' },
  { border: '#ec4899', bg: 'rgba(236,72,153,0.15)',  text: '#be185d', dot: 'bg-pink-500',   label: 'Pink'   },
  { border: '#14b8a6', bg: 'rgba(20,184,166,0.15)',  text: '#0f766e', dot: 'bg-teal-500',   label: 'Teal'   },
  { border: '#eab308', bg: 'rgba(234,179,8,0.15)',   text: '#a16207', dot: 'bg-yellow-500', label: 'Yellow' },
  { border: '#ef4444', bg: 'rgba(239,68,68,0.15)',   text: '#b91c1c', dot: 'bg-red-500',    label: 'Red'    },
];

// Fallback color for unassigned fields
const UNASSIGNED_COLOR = { border: '#94a3b8', bg: 'rgba(148,163,184,0.15)', text: '#475569', dot: 'bg-slate-400', label: 'Any' };

type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface DragState {
  fieldId: string;
  startPctX: number; startPctY: number;
  origX: number; origY: number;
}

interface ResizeState {
  fieldId: string;
  handle: ResizeHandle;
  startPctX: number; startPctY: number;
  origX: number; origY: number;
  origW: number; origH: number;
}

interface LocalRect { x: number; y: number; width: number; height: number }

interface ArmedField {
  typeIdx: number; label: string; required: boolean; signerId: string;
}

interface Props {
  documentId: string;
  filename: string;
  pageCount: number;
  signers: Signer[];
  fields: SignatureField[];
  onRefresh: () => void;
}

interface EditState {
  label: string;
  signerId: string;
  required: boolean;
  fieldType: FieldType;
  page: number;
}

function getFileMode(filename: string): 'pdf' | 'image' | 'office' {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'image';
  return 'office';
}

export function FieldPlacer({ documentId, filename, pageCount, signers, fields, onRefresh }: Props) {
  const fileMode = getFileMode(filename);
  const [currentPage, setCurrentPage]   = useState(1);
  const [totalPages, setTotalPages]     = useState(pageCount);
  const [armed, setArmed]               = useState<ArmedField | null>(null);
  const [canvasSize, setCanvasSize]     = useState({ width: 0, height: 0 });
  const [pdfReady, setPdfReady]         = useState(false);
  const [loadError, setLoadError]       = useState('');
  const [selectedId, setSelectedId]     = useState<string | null>(null);
  const [editState, setEditState]       = useState<EditState | null>(null);
  const [saving, setSaving]             = useState(false);
  const [isDragging, setIsDragging]     = useState(false);

  // Local rects for smooth drag/resize (percentage values)
  const [localRects, setLocalRects]     = useState<Record<string, LocalRect>>({});

  const [docHeight, setDocHeight]       = useState(2000); // for office iframe full-height

  const dragRef       = useRef<DragState | null>(null);
  const resizeRef     = useRef<ResizeState | null>(null);
  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const containerRef  = useRef<HTMLDivElement>(null); // inner content div (fields positioned relative to this)
  const scrollRef     = useRef<HTMLDivElement>(null); // outer scrollable wrapper (non-PDF)
  const iframeRef     = useRef<HTMLIFrameElement>(null);
  const pdfWrapperRef = useRef<HTMLDivElement>(null); // outer card — used to read available width before canvas renders
  const pdfDocRef     = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  // ── PDF loading (PDF only) ────────────────────────────────────
  useEffect(() => {
    if (fileMode !== 'pdf') { setPdfReady(true); return; }
    let cancelled = false;
    setLoadError(''); setPdfReady(false);
    fetch(`/api/documents/${documentId}/file`)
      .then(r => r.arrayBuffer())
      .then(async buf => {
        if (cancelled) return;
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        pdfDocRef.current = pdf;
        setTotalPages(pdf.numPages);
        setPdfReady(true);
      })
      .catch(() => { if (!cancelled) setLoadError('Could not load PDF.'); });
    return () => { cancelled = true; };
  }, [documentId, fileMode]);

  // ── Page rendering (PDF only) ─────────────────────────────────
  useEffect(() => {
    if (fileMode !== 'pdf' || !pdfReady || !pdfDocRef.current || !canvasRef.current) return;
    let cancelled = false;
    pdfDocRef.current.getPage(currentPage).then(page => {
      if (cancelled || !canvasRef.current) return;
      const cw = pdfWrapperRef.current?.clientWidth ?? containerRef.current?.clientWidth ?? 700;
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min((cw - 2) / vp0.width, 2);
      const vp = page.getViewport({ scale });
      const canvas = canvasRef.current;
      canvas.width = vp.width; canvas.height = vp.height;
      setCanvasSize({ width: vp.width, height: vp.height });
      page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp });
    });
    return () => { cancelled = true; };
  }, [pdfReady, currentPage]);

  // ── Helper: mouse → percentage ────────────────────────────────
  // For scrollable non-PDF containers we must add the scroll offset so that
  // field positions are relative to the full document height, not just the visible viewport.
  const toPct = useCallback((clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return { px: 0, py: 0 };
    const r = el.getBoundingClientRect();
    // getBoundingClientRect already reflects scroll position of parent,
    // so no need to add scrollTop manually.
    return {
      px: ((clientX - r.left) / el.offsetWidth)  * 100,
      py: ((clientY - r.top)  / el.offsetHeight) * 100,
    };
  }, []);

  // ── Mouse move (global) ───────────────────────────────────────
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const { px, py } = toPct(e.clientX, e.clientY);

      if (dragRef.current) {
        const { fieldId, startPctX, startPctY, origX, origY } = dragRef.current;
        const field = fields.find(f => f.id === fieldId);
        if (!field) return;
        const newX = Math.max(0, Math.min(origX + (px - startPctX), 100 - field.width));
        const newY = Math.max(0, Math.min(origY + (py - startPctY), 100 - field.height));
        setLocalRects(prev => ({ ...prev, [fieldId]: { ...prev[fieldId], x: newX, y: newY } }));
        return;
      }

      if (resizeRef.current) {
        const { fieldId, handle, startPctX, startPctY, origX, origY, origW, origH } = resizeRef.current;
        const dx = px - startPctX;
        const dy = py - startPctY;
        let nx = origX, ny = origY, nw = origW, nh = origH;

        if (handle.includes('e')) nw = Math.max(1, origW + dx);
        if (handle.includes('w')) { nw = Math.max(1, origW - dx); nx = origX + (origW - nw); }
        if (handle.includes('s')) nh = Math.max(0.5, origH + dy);
        if (handle.includes('n')) { nh = Math.max(0.5, origH - dy); ny = origY + (origH - nh); }

        setLocalRects(prev => ({ ...prev, [fieldId]: { x: nx, y: ny, width: nw, height: nh } }));
      }
    };

    const onUp = async () => {
      setIsDragging(false);
      if (dragRef.current) {
        const { fieldId } = dragRef.current;
        const rect = localRects[fieldId];
        if (rect) await documentsApi.updateField(documentId, fieldId, { x: rect.x, y: rect.y });
        dragRef.current = null;
        onRefresh();
      }
      if (resizeRef.current) {
        const { fieldId } = resizeRef.current;
        const rect = localRects[fieldId];
        if (rect) await documentsApi.updateField(documentId, fieldId, rect);
        resizeRef.current = null;
        onRefresh();
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [toPct, fields, localRects, documentId, onRefresh]);

  // Sync localRects when fields change (after refresh)
  useEffect(() => {
    setLocalRects(prev => {
      const next: Record<string, LocalRect> = {};
      fields.forEach(f => {
        next[f.id] = prev[f.id] ?? { x: f.x, y: f.y, width: f.width, height: f.height };
      });
      return next;
    });
  }, [fields]);

  // ── Click on canvas: place field ─────────────────────────────
  const handleCanvasClick = useCallback(async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!armed || dragRef.current || resizeRef.current) return;
    // Ignore if we just finished a drag/resize
    const { px, py } = toPct(e.clientX, e.clientY);
    const ft = FIELD_TYPES[armed.typeIdx];
    const isCheckbox = ft.label === 'Checkbox';
    // Non-PDF containers span the full document height, so use smaller % defaults
    const defaultW = isCheckbox ? 5  : (fileMode === 'pdf' ? 28 : 18);
    const defaultH = isCheckbox ? 3  : (fileMode === 'pdf' ? 6  : 3);
    await documentsApi.createField(documentId, {
      fieldType: ft.value, label: armed.label, page: currentPage,
      x: Math.max(0, Math.min(px, 85)), y: Math.max(0, Math.min(py, 97)),
      width: defaultW, height: defaultH,
      required: armed.required, signerId: armed.signerId || undefined, aiDetected: false,
    });
    onRefresh();
  }, [armed, toPct, documentId, currentPage, onRefresh]);

  // For non-PDF files show all fields (no page concept); for PDF filter by page
  const fieldsOnPage = fileMode === 'pdf'
    ? fields.filter(f => f.page === currentPage)
    : fields;

  // Returns the color palette entry for a given signerId
  const getSignerColor = (signerId?: string | null) => {
    if (!signerId) return UNASSIGNED_COLOR;
    const idx = signers.findIndex(s => s.id === signerId);
    return SIGNER_COLORS[idx % SIGNER_COLORS.length] ?? UNASSIGNED_COLOR;
  };

  const selectField = (field: SignatureField) => {
    setSelectedId(field.id);
    setArmed(null);
    setEditState({
      label:     field.label ?? '',
      signerId:  field.signerId ?? '',
      required:  field.required,
      fieldType: field.fieldType,
      page:      field.page,
    });
  };

  const handleSaveEdit = async () => {
    if (!selectedId || !editState) return;
    setSaving(true);
    await documentsApi.updateField(documentId, selectedId, {
      label:    editState.label,
      signerId: editState.signerId || undefined,
      required: editState.required,
      fieldType: editState.fieldType,
      page:     editState.page,
    });
    setSaving(false);
    onRefresh();
  };

  const handleDeleteSelected = async () => {
    if (!selectedId) return;
    await documentsApi.deleteField(documentId, selectedId);
    setSelectedId(null);
    setEditState(null);
    onRefresh();
  };

  // ── Resize handle positions ───────────────────────────────────
  const handles: { id: ResizeHandle; style: React.CSSProperties; cursor: string }[] = [
    { id: 'nw', cursor: 'nw-resize', style: { top: -4,    left: -4    } },
    { id: 'ne', cursor: 'ne-resize', style: { top: -4,    right: -4   } },
    { id: 'sw', cursor: 'sw-resize', style: { bottom: -4, left: -4    } },
    { id: 'se', cursor: 'se-resize', style: { bottom: -4, right: -4   } },
    { id: 'n',  cursor: 'n-resize',  style: { top: -4,    left: '50%', transform: 'translateX(-50%)' } },
    { id: 's',  cursor: 's-resize',  style: { bottom: -4, left: '50%', transform: 'translateX(-50%)' } },
    { id: 'e',  cursor: 'e-resize',  style: { right: -4,  top: '50%',  transform: 'translateY(-50%)' } },
    { id: 'w',  cursor: 'w-resize',  style: { left: -4,   top: '50%',  transform: 'translateY(-50%)' } },
  ];

  return (
    <div className="grid grid-cols-[260px_1fr] gap-4 min-h-[600px]">

      {/* ── Left Panel ─────────────────────────────── */}
      <div className="space-y-3 overflow-y-auto max-h-[85vh] pr-1">

        <div className="card p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
            {armed ? '👆 Click on document to place' : 'Select a field type'}
          </p>
          <div className="space-y-1.5">
            {FIELD_TYPES.map((ft, idx) => (
              <button key={idx}
                onClick={() => armed?.typeIdx === idx ? setArmed(null) : setArmed({ typeIdx: idx, label: ft.defaultLabel, required: true, signerId: '' })}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border-2 text-sm font-medium transition-all ${
                  armed?.typeIdx === idx ? ft.color + ' shadow-sm' : 'border-gray-200 text-gray-700 hover:border-gray-300 bg-white'
                }`}
              >
                <span className="text-base w-5 text-center">{ft.icon}</span>
                <span className="flex-1 text-left">{ft.label}</span>
                {armed?.typeIdx === idx && <span className="text-xs bg-white/70 px-1.5 py-0.5 rounded-full">✓</span>}
              </button>
            ))}
          </div>
        </div>

        {armed && (
          <div className="card p-4 space-y-3 border-2 border-blue-300">
            <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Field Settings</p>
            <div>
              <label className="label">Label</label>
              <input className="input text-sm" value={armed.label} onChange={e => setArmed({ ...armed, label: e.target.value })} />
            </div>
            {signers.length > 0 && (
              <div>
                <label className="label">Assign to Signer</label>
                <select className="input text-sm" value={armed.signerId} onChange={e => setArmed({ ...armed, signerId: e.target.value })}>
                  <option value="">— Any signer —</option>
                  {signers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div className="flex gap-2">
              {[true, false].map(req => (
                <button key={String(req)} onClick={() => setArmed({ ...armed, required: req })}
                  className={`flex-1 text-sm py-2 rounded-lg border-2 font-medium transition-all ${
                    armed.required === req
                      ? req ? 'border-red-400 bg-red-50 text-red-600' : 'border-purple-400 bg-purple-50 text-purple-600'
                      : 'border-gray-200 text-gray-500'
                  }`}
                >
                  {req ? '✅ Required' : '☁️ Optional'}
                </button>
              ))}
            </div>
            <button onClick={() => setArmed(null)} className="btn-secondary w-full text-sm">✕ Cancel</button>
          </div>
        )}

        {/* ── Edit Panel ── shown when a field is selected */}
        {selectedId && editState && (
          <div className="card p-4 space-y-3 border-2 border-indigo-300">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Edit Field</p>
              <button
                onClick={() => { setSelectedId(null); setEditState(null); }}
                className="text-gray-400 hover:text-gray-600 text-xs"
              >✕</button>
            </div>

            {/* Field Type */}
            <div>
              <label className="label">Field Type</label>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { v: 'signature' as FieldType, icon: '✍️', l: 'Sign' },
                  { v: 'initials'  as FieldType, icon: '🔤', l: 'Init' },
                  { v: 'text'      as FieldType, icon: '👤', l: 'Text' },
                  { v: 'date'      as FieldType, icon: '📅', l: 'Date' },
                  { v: 'checkbox'  as FieldType, icon: '☑️', l: 'Check' },
                ].map(opt => (
                  <button key={opt.v}
                    onClick={() => setEditState({ ...editState, fieldType: opt.v })}
                    className={`flex flex-col items-center py-1.5 rounded-lg border-2 text-xs font-medium transition-all ${
                      editState.fieldType === opt.v
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                        : 'border-gray-200 text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <span>{opt.icon}</span>
                    <span>{opt.l}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Label */}
            <div>
              <label className="label">Label</label>
              <input
                className="input text-sm"
                value={editState.label}
                onChange={e => setEditState({ ...editState, label: e.target.value })}
                placeholder="Field label"
              />
            </div>

            {/* Page — only relevant for PDF */}
            {fileMode === 'pdf' && <div>
              <label className="label">Page</label>
              <select
                className="input text-sm"
                value={editState.page}
                onChange={e => setEditState({ ...editState, page: Number(e.target.value) })}
              >
                {Array.from({ length: totalPages }, (_, i) => (
                  <option key={i + 1} value={i + 1}>Page {i + 1}</option>
                ))}
              </select>
            </div>}

            {/* Signer */}
            {signers.length > 0 && (
              <div>
                <label className="label">Assigned Signer</label>
                <select
                  className="input text-sm"
                  value={editState.signerId}
                  onChange={e => setEditState({ ...editState, signerId: e.target.value })}
                >
                  <option value="">— Any signer —</option>
                  {signers.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Required */}
            <div>
              <label className="label">Requirement</label>
              <div className="flex gap-2">
                {[true, false].map(req => (
                  <button key={String(req)}
                    onClick={() => setEditState({ ...editState, required: req })}
                    className={`flex-1 text-sm py-1.5 rounded-lg border-2 font-medium transition-all ${
                      editState.required === req
                        ? req ? 'border-red-400 bg-red-50 text-red-600' : 'border-purple-400 bg-purple-50 text-purple-600'
                        : 'border-gray-200 text-gray-400'
                    }`}
                  >
                    {req ? '✅ Required' : '☁️ Optional'}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleSaveEdit}
                disabled={saving}
                className="btn-primary flex-1 text-sm py-2"
              >
                {saving ? 'Saving…' : '💾 Save Changes'}
              </button>
              <button
                onClick={handleDeleteSelected}
                className="btn-danger text-sm px-3 py-2"
                title="Delete field"
              >
                🗑️
              </button>
            </div>
          </div>
        )}

        {/* Signer color legend */}
        {signers.length > 0 && (
          <div className="card p-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Signer Colors</p>
            <div className="space-y-1.5">
              {signers.map((s, idx) => {
                const sc = SIGNER_COLORS[idx % SIGNER_COLORS.length];
                return (
                  <div key={s.id} className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0 border"
                      style={{ background: sc.border, borderColor: sc.border }}
                    />
                    <span className="text-xs text-gray-700 truncate">{s.name}</span>
                  </div>
                );
              })}
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full flex-shrink-0 border"
                  style={{ background: UNASSIGNED_COLOR.border, borderColor: UNASSIGNED_COLOR.border }}
                />
                <span className="text-xs text-gray-400 italic">Any signer</span>
              </div>
            </div>
          </div>
        )}

        <div className="card p-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">
            Placed Fields ({fields.length})
          </p>
          {fields.length === 0
            ? <p className="text-xs text-gray-400 text-center py-3">No fields yet</p>
            : (
              <div className="space-y-1.5">
                {fields.map(f => {
                  const ft = FIELD_TYPES.find(t => t.value === f.fieldType) ?? FIELD_TYPES[0];
                  const signer = signers.find(s => s.id === f.signerId);
                  const sc = getSignerColor(f.signerId);
                  return (
                    <div key={f.id}
                      onClick={() => { setCurrentPage(f.page); selectField(f); }}
                      className={`group flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-all ${selectedId === f.id ? 'border' : 'hover:bg-gray-50'}`}
                      style={selectedId === f.id ? { background: sc.bg, borderColor: sc.border } : {}}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ background: sc.border }}
                      />
                      <span className="text-sm">{ft.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-gray-800 truncate">{f.label || f.fieldType}</p>
                        <p className="text-xs text-gray-400">
                          Pg {f.page}{signer ? ` · ${signer.name}` : ''} ·{' '}
                          <span className={f.required ? 'text-red-400' : 'text-purple-400'}>{f.required ? 'req' : 'opt'}</span>
                        </p>
                      </div>
                      <button
                        onClick={async e => { e.stopPropagation(); await documentsApi.deleteField(documentId, f.id); setSelectedId(null); onRefresh(); }}
                        className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          }
        </div>
      </div>

      {/* ── Right Panel ────────────────────────────── */}
      <div className="flex flex-col gap-2">
        {fileMode === 'pdf' && totalPages > 1 && (
          <div className="flex items-center justify-center gap-3">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-40">← Prev</button>
            <span className="text-sm text-gray-600 font-medium">Page {currentPage} of {totalPages}</span>
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-40">Next →</button>
          </div>
        )}

        {armed && (
          <div className="bg-blue-600 text-white text-sm text-center py-2 rounded-lg font-medium">
            👆 Click on the document to place <strong>{armed.label}</strong>
          </div>
        )}

        <div className="text-xs text-gray-400 text-center">
          {!armed && fields.length > 0 && '↔ Drag to move · ↘ Drag corners/edges to resize'}
        </div>

        {/* ── PDF mode: fixed-size canvas, no scroll ── */}
        {fileMode === 'pdf' && (
        <div ref={pdfWrapperRef} className="card overflow-hidden select-none">
          {loadError ? (
            <div className="flex items-center justify-center h-64 text-red-500 text-sm">{loadError}</div>
          ) : !pdfReady ? (
            <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Loading document…</div>
          ) : (
            <div
              ref={containerRef}
              className="relative cursor-default"
              style={{ width: canvasSize.width, height: canvasSize.height }}
            >
              <canvas ref={canvasRef} className="block" />
              {armed && <div className="absolute inset-0 cursor-crosshair z-30" onClick={handleCanvasClick} />}

              {fieldsOnPage.map(field => {
                const ft = FIELD_TYPES.find(t => t.value === field.fieldType) ?? FIELD_TYPES[0];
                const rect = localRects[field.id] ?? { x: field.x, y: field.y, width: field.width, height: field.height };
                const isSelected = selectedId === field.id;
                const sc = getSignerColor(field.signerId);

                return (
                  <div
                    key={field.id}
                    className={`absolute rounded flex items-center justify-center overflow-visible ${
                      isSelected ? 'ring-2 ring-offset-1' : ''
                    }`}
                    style={{
                      left:        `${rect.x}%`,
                      top:         `${rect.y}%`,
                      width:       `${rect.width}%`,
                      height:      `${rect.height}%`,
                      cursor:      armed ? 'crosshair' : 'move',
                      zIndex:      isSelected ? 20 : 10,
                      border:      `2px solid ${sc.border}`,
                      background:  sc.bg,
                      color:       sc.text,
                      outlineColor: isSelected ? sc.border : undefined,
                    }}
                    onMouseDown={e => {
                      if (armed) return;
                      e.stopPropagation();
                      setIsDragging(true);
                      selectField(field);
                      const { px, py } = toPct(e.clientX, e.clientY);
                      dragRef.current = {
                        fieldId: field.id,
                        startPctX: px, startPctY: py,
                        origX: rect.x, origY: rect.y,
                      };
                    }}
                  >
                    {/* Label */}
                    <span className="text-xs font-semibold px-1 leading-tight truncate pointer-events-none">
                      {ft.icon} {field.label || field.fieldType}
                    </span>

                    {/* Resize handles — only on selected field */}
                    {isSelected && !armed && handles.map(h => (
                      <div
                        key={h.id}
                        className="absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-sm z-30"
                        style={{ ...h.style, cursor: h.cursor }}
                        onMouseDown={e => {
                          e.stopPropagation();
                          setIsDragging(true);
                          const { px, py } = toPct(e.clientX, e.clientY);
                          resizeRef.current = {
                            fieldId: field.id, handle: h.id,
                            startPctX: px, startPctY: py,
                            origX: rect.x, origY: rect.y,
                            origW: rect.width, origH: rect.height,
                          };
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )} {/* end PDF mode */}

        {/* ── Image / Office mode: outer div scrolls, inner div has full doc height ── */}
        {fileMode !== 'pdf' && (
        <div
          ref={scrollRef}
          className="card select-none"
          style={{ maxHeight: '82vh', overflowY: 'auto', overflowX: 'hidden' }}
        >
          {loadError ? (
            <div className="flex items-center justify-center h-64 text-red-500 text-sm">{loadError}</div>
          ) : (
            <div
              ref={containerRef}
              className="relative"
              style={{ width: '100%', minHeight: 200 }}
            >
              {fileMode === 'image' && (
                <img
                  src={`/api/documents/${documentId}/file`}
                  alt="document"
                  className="block w-full select-none"
                  style={{ pointerEvents: (armed || isDragging) ? 'none' : 'auto' }}
                  draggable={false}
                />
              )}
              {fileMode === 'office' && (
                <iframe
                  ref={iframeRef}
                  src={`/api/documents/${documentId}/preview`}
                  className="block w-full"
                  style={{
                    height: docHeight,
                    border: 'none',
                    pointerEvents: (armed || isDragging) ? 'none' : 'auto',
                  }}
                  title="document preview"
                  sandbox="allow-same-origin allow-scripts"
                  onLoad={() => {
                    try {
                      const h = iframeRef.current?.contentDocument?.documentElement?.scrollHeight;
                      if (h && h > 100) setDocHeight(h + 32);
                    } catch {}
                  }}
                />
              )}

              {/* Click-capture overlay when armed */}
              {armed && (
                <div
                  className="absolute inset-0 cursor-crosshair z-30"
                  onClick={handleCanvasClick}
                />
              )}

              {/* Field overlays — scroll with document since they're inside containerRef */}
              {fieldsOnPage.map(field => {
                const ft = FIELD_TYPES.find(t => t.value === field.fieldType) ?? FIELD_TYPES[0];
                const rect = localRects[field.id] ?? { x: field.x, y: field.y, width: field.width, height: field.height };
                const isSelected = selectedId === field.id;
                const sc = getSignerColor(field.signerId);

                return (
                  <div
                    key={field.id}
                    className={`absolute rounded flex items-center justify-center overflow-visible ${isSelected ? 'ring-2 ring-offset-1' : ''}`}
                    style={{
                      left:        `${rect.x}%`,
                      top:         `${rect.y}%`,
                      width:       `${rect.width}%`,
                      height:      `${rect.height}%`,
                      cursor:      armed ? 'crosshair' : 'move',
                      zIndex:      isSelected ? 20 : 10,
                      border:      `2px solid ${sc.border}`,
                      background:  sc.bg,
                      color:       sc.text,
                      outlineColor: isSelected ? sc.border : undefined,
                    }}
                    onMouseDown={e => {
                      if (armed) return;
                      e.stopPropagation();
                      setIsDragging(true);
                      selectField(field);
                      const { px, py } = toPct(e.clientX, e.clientY);
                      dragRef.current = { fieldId: field.id, startPctX: px, startPctY: py, origX: rect.x, origY: rect.y };
                    }}
                  >
                    <span className="text-xs font-semibold px-1 leading-tight truncate pointer-events-none">
                      {ft.icon} {field.label || field.fieldType}
                    </span>
                    {isSelected && !armed && handles.map(h => (
                      <div
                        key={h.id}
                        className="absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-sm z-30"
                        style={{ ...h.style, cursor: h.cursor }}
                        onMouseDown={e => {
                          e.stopPropagation();
                          setIsDragging(true);
                          const { px, py } = toPct(e.clientX, e.clientY);
                          resizeRef.current = { fieldId: field.id, handle: h.id, startPctX: px, startPctY: py, origX: rect.x, origY: rect.y, origW: rect.width, origH: rect.height };
                        }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )} {/* end image/office mode */}

      </div>
    </div>
  );
}
