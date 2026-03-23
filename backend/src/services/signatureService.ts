import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { PDFDocument, rgb } from 'pdf-lib';
import db from '../config/database';
import type { Signature, SignatureType } from '../types';
import { listFields } from './fieldService';

const SIG_DIR = path.join(__dirname, '../../signatures');
if (!fs.existsSync(SIG_DIR)) fs.mkdirSync(SIG_DIR, { recursive: true });

function rowToSignature(row: Record<string, unknown>): Signature {
  return {
    id: row.id as string,
    signerId: row.signer_id as string,
    documentId: row.document_id as string,
    fieldId: row.field_id as string | undefined,
    type: row.type as SignatureType,
    dataUrl: row.data_url as string,
    filepath: row.filepath as string | undefined,
    fontFamily: row.font_family as string | undefined,
    createdAt: row.created_at as string,
  };
}

export async function saveSignature(
  signerId: string,
  documentId: string,
  dataUrl: string,
  type: SignatureType,
  fieldId?: string,
  fontFamily?: string
): Promise<Signature> {
  const id = uuidv4();
  const filename = `sig-${id}.png`;
  const filepath = path.join(SIG_DIR, filename);

  // Save base64 image to disk
  const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '');
  fs.writeFileSync(filepath, Buffer.from(base64Data, 'base64'));

  db.prepare(`
    INSERT INTO signatures (id, signer_id, document_id, field_id, type, data_url, filepath, font_family)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, signerId, documentId, fieldId ?? null, type, dataUrl, filepath, fontFamily ?? null);

  return rowToSignature(
    db.prepare('SELECT * FROM signatures WHERE id = ?').get(id) as Record<string, unknown>
  );
}

export async function getSignaturesForDocument(documentId: string): Promise<Signature[]> {
  const rows = db
    .prepare('SELECT * FROM signatures WHERE document_id = ?')
    .all(documentId) as Record<string, unknown>[];
  return rows.map(rowToSignature);
}

export async function embedSignaturesIntoPdf(
  originalPath: string,
  documentId: string,
  outputPath: string
): Promise<void> {
  const pdfBytes = fs.readFileSync(originalPath);
  const pdfDoc = await PDFDocument.load(pdfBytes);

  const fields = await listFields(documentId);
  const signatures = await getSignaturesForDocument(documentId);

  const sigsByField: Record<string, Signature> = {};
  for (const sig of signatures) {
    if (sig.fieldId) sigsByField[sig.fieldId] = sig;
  }

  for (const field of fields) {
    const sig = sigsByField[field.id];
    if (!sig) continue;

    const pages = pdfDoc.getPages();
    const page = pages[field.page - 1];
    if (!page) continue;

    const { width: pageWidth, height: pageHeight } = page.getSize();

    const x = (field.x / 100) * pageWidth;
    const y = pageHeight - ((field.y / 100) * pageHeight) - ((field.height / 100) * pageHeight);
    const w = (field.width / 100) * pageWidth;
    const h = (field.height / 100) * pageHeight;

    if (field.fieldType === 'date' && field.value) {
      page.drawText(field.value, {
        x, y: y + h / 4,
        size: 10,
        color: rgb(0, 0, 0),
      });
    } else if (field.fieldType === 'text' && field.value) {
      page.drawText(field.value, {
        x, y: y + h / 4,
        size: 10,
        color: rgb(0, 0, 0),
      });
    } else if (sig.filepath && fs.existsSync(sig.filepath)) {
      const imgBytes = fs.readFileSync(sig.filepath);
      const image = await pdfDoc.embedPng(imgBytes);
      page.drawImage(image, { x, y, width: w, height: h, opacity: 1 });
    }
  }

  const signedBytes = await pdfDoc.save();
  fs.writeFileSync(outputPath, signedBytes);
}
