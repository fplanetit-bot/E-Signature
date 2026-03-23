import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { PDFDocument } from 'pdf-lib';
import db from '../config/database';
import type { Document, DocumentStatus } from '../types';

function rowToDocument(row: Record<string, unknown>): Document {
  return {
    id: row.id as string,
    title: row.title as string,
    filename: row.filename as string,
    filepath: row.filepath as string,
    filesize: row.filesize as number,
    pageCount: row.page_count as number | undefined,
    status: row.status as DocumentStatus,
    ownerEmail: row.owner_email as string,
    signedFilepath: row.signed_filepath as string | undefined,
    aiAnalysis: row.ai_analysis ? JSON.parse(row.ai_analysis as string) : undefined,
    expiresAt: row.expires_at as string | undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function createDocument(
  file: Express.Multer.File,
  title: string,
  ownerEmail: string
): Promise<Document> {
  const id = uuidv4();

  let pageCount: number | undefined;
  try {
    const pdfBytes = fs.readFileSync(file.path);
    const pdfDoc = await PDFDocument.load(pdfBytes);
    pageCount = pdfDoc.getPageCount();
  } catch {
    pageCount = undefined;
  }

  const stmt = db.prepare(`
    INSERT INTO documents (id, title, filename, filepath, filesize, page_count, owner_email)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, title, file.originalname, file.path, file.size, pageCount ?? null, ownerEmail);

  return getDocumentById(id) as Promise<Document>;
}

export async function getDocumentById(id: string): Promise<Document | null> {
  const row = db.prepare('SELECT * FROM documents WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return rowToDocument(row);
}

export async function listDocuments(filters?: { status?: string; ownerEmail?: string }): Promise<Document[]> {
  let query = 'SELECT * FROM documents WHERE 1=1';
  const params: unknown[] = [];

  if (filters?.status) {
    query += ' AND status = ?';
    params.push(filters.status);
  }
  if (filters?.ownerEmail) {
    query += ' AND owner_email = ?';
    params.push(filters.ownerEmail);
  }

  query += ' ORDER BY created_at DESC';
  const rows = db.prepare(query).all(...params) as Record<string, unknown>[];
  return rows.map(rowToDocument);
}

export async function updateDocument(
  id: string,
  updates: Partial<Pick<Document, 'title' | 'status' | 'expiresAt' | 'signedFilepath' | 'aiAnalysis'>>
): Promise<Document | null> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title); }
  if (updates.status !== undefined) { fields.push('status = ?'); values.push(updates.status); }
  if (updates.expiresAt !== undefined) { fields.push('expires_at = ?'); values.push(updates.expiresAt); }
  if (updates.signedFilepath !== undefined) { fields.push('signed_filepath = ?'); values.push(updates.signedFilepath); }
  if (updates.aiAnalysis !== undefined) { fields.push('ai_analysis = ?'); values.push(JSON.stringify(updates.aiAnalysis)); }

  if (fields.length === 0) return getDocumentById(id);

  fields.push("updated_at = datetime('now')");
  values.push(id);

  db.prepare(`UPDATE documents SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  return getDocumentById(id);
}

export async function deleteDocument(id: string): Promise<void> {
  const doc = await getDocumentById(id);
  if (!doc) return;

  if (fs.existsSync(doc.filepath)) fs.unlinkSync(doc.filepath);
  if (doc.signedFilepath && fs.existsSync(doc.signedFilepath)) fs.unlinkSync(doc.signedFilepath);

  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
}

export function getDocumentFilePath(doc: Document): string {
  return path.resolve(doc.filepath);
}

export function getSignedFilePath(documentId: string): string {
  const dir = path.join(__dirname, '../../signed');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `signed-${documentId}.pdf`);
}
