import { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';

const FONTS = [
  { label: 'Arial',            value: 'Arial, sans-serif' },
  { label: 'Times New Roman',  value: "'Times New Roman', Times, serif" },
  { label: 'Helvetica',        value: 'Helvetica, Arial, sans-serif' },
];

const SIZES = [10, 12, 14, 16, 18, 24];

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (value: string, fontFamily: string, fontSize: number) => void;
  fieldType: 'text' | 'date' | 'initials' | 'checkbox';
  fieldLabel?: string;
}

export function TextFieldModal({ isOpen, onClose, onSave, fieldType, fieldLabel }: Props) {
  const defaultText = fieldType === 'date' ? new Date().toLocaleDateString() : '';
  const [text, setText] = useState(defaultText);
  const [font, setFont] = useState(FONTS[0].value);
  const [size, setSize] = useState(14);

  useEffect(() => {
    if (isOpen) {
      setText(fieldType === 'date' ? new Date().toLocaleDateString() : '');
      setFont(FONTS[0].value);
      setSize(fieldType === 'initials' ? 18 : 14);
    }
  }, [isOpen, fieldType]);

  const handleSave = () => {
    if (!text.trim()) return;
    onSave(text.trim(), font, size);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={fieldLabel || (fieldType === 'date' ? 'Enter Date' : fieldType === 'initials' ? 'Enter Initials' : 'Enter Text')} size="md">
      <div className="space-y-4">

        {/* Text input */}
        <div>
          <label className="label">Value</label>
          <input
            className="input"
            style={{ fontFamily: font, fontSize: size }}
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={fieldType === 'date' ? 'e.g. 01/01/2025' : fieldType === 'initials' ? 'e.g. JD' : 'Enter text…'}
            autoFocus
          />
        </div>

        {/* Font selector */}
        <div>
          <label className="label">Font</label>
          <div className="flex gap-2 flex-wrap">
            {FONTS.map(f => (
              <button
                key={f.value}
                onClick={() => setFont(f.value)}
                style={{ fontFamily: f.value, fontSize: 14 }}
                className={`px-3 py-1.5 rounded-lg border transition-colors ${
                  font === f.value
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-gray-300 hover:border-gray-400 text-gray-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Size selector */}
        <div>
          <label className="label">Text Size</label>
          <div className="flex gap-2 flex-wrap">
            {SIZES.map(s => (
              <button
                key={s}
                onClick={() => setSize(s)}
                className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                  size === s
                    ? 'border-blue-600 bg-blue-50 text-blue-700 font-medium'
                    : 'border-gray-300 hover:border-gray-400 text-gray-700'
                }`}
              >
                {s}px
              </button>
            ))}
          </div>
        </div>

        {/* Preview */}
        {text && (
          <div className="border border-gray-200 rounded-lg p-4 bg-gray-50 min-h-[60px] flex items-center justify-center">
            <span style={{ fontFamily: font, fontSize: size, color: '#1e3a8a' }}>
              {text}
            </span>
          </div>
        )}

        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button onClick={handleSave} disabled={!text.trim()} className="btn-primary flex-1">
            Confirm
          </button>
        </div>
      </div>
    </Modal>
  );
}
