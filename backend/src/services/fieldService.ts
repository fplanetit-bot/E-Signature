import { v4 as uuidv4 } from 'uuid';
import db from '../config/database';
import type { SignatureField, FieldType, DetectedField } from '../types';

function rowToField(row: Record<string, unknown>): SignatureField {
  return {
    id: row.id as string,
    documentId: row.document_id as string,
    signerId: row.signer_id as string | undefined,
    fieldType: row.field_type as FieldType,
    page: row.page as number,
    x: row.x as number,
    y: row.y as number,
    width: row.width as number,
    height: row.height as number,
    label: row.label as string | undefined,
    required: Boolean(row.required),
    aiDetected: Boolean(row.ai_detected),
    value: row.value as string | undefined,
    createdAt: row.created_at as string,
  };
}

export async function createField(
  documentId: string,
  data: {
    signerId?: string;
    fieldType: FieldType;
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
    required?: boolean;
    aiDetected?: boolean;
  }
): Promise<SignatureField> {
  const id = uuidv4();
  db.prepare(`
    INSERT INTO signature_fields (id, document_id, signer_id, field_type, page, x, y, width, height, label, required, ai_detected)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, documentId, data.signerId ?? null, data.fieldType,
    data.page, data.x, data.y, data.width, data.height,
    data.label ?? null, data.required !== false ? 1 : 0, data.aiDetected ? 1 : 0
  );
  return getFieldById(id) as Promise<SignatureField>;
}

export async function getFieldById(id: string): Promise<SignatureField | null> {
  const row = db.prepare('SELECT * FROM signature_fields WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return rowToField(row);
}

export async function listFields(documentId: string): Promise<SignatureField[]> {
  const rows = db
    .prepare('SELECT * FROM signature_fields WHERE document_id = ? ORDER BY page ASC, y ASC')
    .all(documentId) as Record<string, unknown>[];
  return rows.map(rowToField);
}

export async function listFieldsForSigner(documentId: string, signerId: string): Promise<SignatureField[]> {
  const rows = db
    .prepare('SELECT * FROM signature_fields WHERE document_id = ? AND signer_id = ? ORDER BY page ASC, y ASC')
    .all(documentId, signerId) as Record<string, unknown>[];
  return rows.map(rowToField);
}

export async function updateField(
  id: string,
  updates: Partial<Pick<SignatureField, 'signerId' | 'fieldType' | 'page' | 'x' | 'y' | 'width' | 'height' | 'label' | 'required' | 'value'>>
): Promise<SignatureField | null> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.signerId !== undefined) { fields.push('signer_id = ?'); values.push(updates.signerId); }
  if (updates.fieldType !== undefined) { fields.push('field_type = ?'); values.push(updates.fieldType); }
  if (updates.page !== undefined) { fields.push('page = ?'); values.push(updates.page); }
  if (updates.x !== undefined) { fields.push('x = ?'); values.push(updates.x); }
  if (updates.y !== undefined) { fields.push('y = ?'); values.push(updates.y); }
  if (updates.width !== undefined) { fields.push('width = ?'); values.push(updates.width); }
  if (updates.height !== undefined) { fields.push('height = ?'); values.push(updates.height); }
  if (updates.label !== undefined) { fields.push('label = ?'); values.push(updates.label); }
  if (updates.required !== undefined) { fields.push('required = ?'); values.push(updates.required ? 1 : 0); }
  if (updates.value !== undefined) { fields.push('value = ?'); values.push(updates.value); }

  if (fields.length === 0) return getFieldById(id);
  values.push(id);
  db.prepare(`UPDATE signature_fields SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  return getFieldById(id);
}

export async function bulkCreateFields(documentId: string, detected: DetectedField[], signerId?: string): Promise<SignatureField[]> {
  const created: SignatureField[] = [];
  for (const f of detected) {
    const field = await createField(documentId, {
      signerId,
      fieldType: f.fieldType,
      page: f.page,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      label: f.label,
      required: true,
      aiDetected: true,
    });
    created.push(field);
  }
  return created;
}

export async function deleteField(id: string): Promise<void> {
  db.prepare('DELETE FROM signature_fields WHERE id = ?').run(id);
}
