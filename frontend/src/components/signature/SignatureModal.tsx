import React, { useRef, useState, useCallback } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { Modal } from '../common/Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dataUrl: string, type: 'drawn' | 'typed' | 'uploaded', fontFamily?: string, fontSize?: number) => void;
  title?: string;
}

const FONTS = [
  { name: 'Cursive',  value: 'cursive' },
  { name: 'Script',   value: "'Brush Script MT', cursive" },
  { name: 'Serif',    value: 'Georgia, serif' },
  { name: 'Sans',     value: 'Arial, sans-serif' },
  { name: 'Arial',    value: 'Arial, sans-serif' },
  { name: 'Times NR', value: "'Times New Roman', Times, serif" },
  { name: 'Helvetica',value: 'Helvetica, Arial, sans-serif' },
];

const SIG_SIZES = [24, 32, 40, 48, 56];

export function SignatureModal({ isOpen, onClose, onSave, title = 'Create Signature' }: Props) {
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedText, setTypedText] = useState('');
  const [selectedFont, setSelectedFont] = useState(FONTS[0].value);
  const [selectedSize, setSelectedSize] = useState(48);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);
  const canvasRef = useRef<SignatureCanvas>(null);

  const handleSave = useCallback(() => {
    if (tab === 'draw') {
      if (!canvasRef.current || canvasRef.current.isEmpty()) return;
      const dataUrl = canvasRef.current.getTrimmedCanvas().toDataURL('image/png');
      onSave(dataUrl, 'drawn');
    } else if (tab === 'type') {
      if (!typedText.trim()) return;
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 120;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#1e3a8a';
      ctx.font = `${selectedSize}px ${selectedFont}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(typedText, 20, 60);
      onSave(canvas.toDataURL('image/png'), 'typed', selectedFont, selectedSize);
    } else if (tab === 'upload' && uploadedDataUrl) {
      onSave(uploadedDataUrl, 'uploaded');
    }
    onClose();
  }, [tab, typedText, selectedFont, selectedSize, uploadedDataUrl, onSave, onClose]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setUploadedDataUrl(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const canSave =
    (tab === 'draw') ||
    (tab === 'type' && typedText.trim().length > 0) ||
    (tab === 'upload' && uploadedDataUrl !== null);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="lg">
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex border-b border-gray-200">
          {(['draw', 'type', 'upload'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 ${
                tab === t
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t === 'draw' ? 'Draw' : t === 'type' ? 'Type' : 'Upload'}
            </button>
          ))}
        </div>

        {/* Draw Tab */}
        {tab === 'draw' && (
          <div className="space-y-2">
            <SignatureCanvas
              ref={canvasRef}
              canvasProps={{
                width: 500,
                height: 150,
                className: 'signature-canvas w-full',
              }}
              backgroundColor="rgba(0,0,0,0)"
              penColor="#1e3a8a"
            />
            <button
              onClick={() => canvasRef.current?.clear()}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              Clear
            </button>
          </div>
        )}

        {/* Type Tab */}
        {tab === 'type' && (
          <div className="space-y-3">
            <input
              type="text"
              className="input"
              style={{ fontFamily: selectedFont, fontSize: selectedSize * 0.6 }}
              placeholder="Type your signature"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
            />

            {/* Font */}
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1.5">Font</p>
              <div className="flex gap-2 flex-wrap">
                {FONTS.map((f) => (
                  <button
                    key={f.value}
                    onClick={() => setSelectedFont(f.value)}
                    style={{ fontFamily: f.value }}
                    className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                      selectedFont === f.value
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-300 hover:border-gray-400 text-gray-700'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Size */}
            <div>
              <p className="text-xs font-medium text-gray-500 mb-1.5">Size</p>
              <div className="flex gap-2 flex-wrap">
                {SIG_SIZES.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSelectedSize(s)}
                    className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                      selectedSize === s
                        ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                        : 'border-gray-300 hover:border-gray-400 text-gray-700'
                    }`}
                  >
                    {s}px
                  </button>
                ))}
              </div>
            </div>

            {typedText && (
              <div
                className="border border-gray-200 rounded-lg p-4 text-blue-900 text-center bg-gray-50 min-h-[60px] flex items-center justify-center"
                style={{ fontFamily: selectedFont, fontSize: selectedSize * 0.6 }}
              >
                {typedText}
              </div>
            )}
          </div>
        )}

        {/* Upload Tab */}
        {tab === 'upload' && (
          <div className="space-y-3">
            <label className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center cursor-pointer hover:border-gray-400 block">
              <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
              <p className="text-sm text-gray-500">Click to upload signature image (PNG, JPG)</p>
            </label>
            {uploadedDataUrl && (
              <img src={uploadedDataUrl} alt="Uploaded signature" className="max-h-24 object-contain mx-auto" />
            )}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button onClick={handleSave} disabled={!canSave} className="btn-primary flex-1">
            Save Signature
          </button>
        </div>
      </div>
    </Modal>
  );
}
