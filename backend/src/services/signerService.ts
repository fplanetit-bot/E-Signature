import { v4 as uuidv4 } from 'uuid';
import db from '../config/database';
import type { Signer, SignerStatus } from '../types';
import { generateToken, getTokenExpiry } from '../utils/tokenHelpers';

function rowToSigner(row: Record<string, unknown>): Signer {
  return {
    id: row.id as string,
    documentId: row.document_id as string,
    name: row.name as string,
    email: row.email as string,
    orderIndex: row.order_index as number,
    status: row.status as SignerStatus,
    token: row.token as string | undefined,
    tokenExpiresAt: row.token_expires_at as string | undefined,
    message: row.message as string | undefined,
    signedAt: row.signed_at as string | undefined,
    rejectedAt: row.rejected_at as string | undefined,
    rejectionReason: row.rejection_reason as string | undefined,
    ipAddress: row.ip_address as string | undefined,
    userAgent: row.user_agent as string | undefined,
    createdAt: row.created_at as string,
  };
}

export async function addSigner(
  documentId: string,
  name: string,
  email: string,
  orderIndex: number,
  message?: string
): Promise<Signer> {
  const id = uuidv4();
  db.prepare(`
    INSERT INTO signers (id, document_id, name, email, order_index, message)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, documentId, name, email, orderIndex, message ?? null);

  return getSignerById(id) as Promise<Signer>;
}

export async function getSignerById(id: string): Promise<Signer | null> {
  const row = db.prepare('SELECT * FROM signers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return rowToSigner(row);
}

export async function getSignerByToken(token: string): Promise<Signer | null> {
  const row = db.prepare('SELECT * FROM signers WHERE token = ?').get(token) as Record<string, unknown> | undefined;
  if (!row) return null;
  return rowToSigner(row);
}

export async function listSigners(documentId: string): Promise<Signer[]> {
  const rows = db
    .prepare('SELECT * FROM signers WHERE document_id = ? ORDER BY order_index ASC, created_at ASC')
    .all(documentId) as Record<string, unknown>[];
  return rows.map(rowToSigner);
}

export async function updateSigner(
  id: string,
  updates: Partial<Pick<Signer, 'name' | 'email' | 'orderIndex' | 'status' | 'message' | 'signedAt' | 'rejectedAt' | 'rejectionReason' | 'ipAddress' | 'userAgent'>>
): Promise<Signer | null> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name); }
  if (updates.email !== undefined) { fields.push('email = ?'); values.push(updates.email); }
  if (updates.orderIndex !== undefined) { fields.push('order_index = ?'); values.push(updates.orderIndex); }
  if (updates.status !== undefined) { fields.push('status = ?'); values.push(updates.status); }
  if (updates.message !== undefined) { fields.push('message = ?'); values.push(updates.message); }
  if (updates.signedAt !== undefined) { fields.push('signed_at = ?'); values.push(updates.signedAt); }
  if (updates.rejectedAt !== undefined) { fields.push('rejected_at = ?'); values.push(updates.rejectedAt); }
  if (updates.rejectionReason !== undefined) { fields.push('rejection_reason = ?'); values.push(updates.rejectionReason); }
  if (updates.ipAddress !== undefined) { fields.push('ip_address = ?'); values.push(updates.ipAddress); }
  if (updates.userAgent !== undefined) { fields.push('user_agent = ?'); values.push(updates.userAgent); }

  if (fields.length === 0) return getSignerById(id);
  values.push(id);
  db.prepare(`UPDATE signers SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  return getSignerById(id);
}

export async function generateSigningToken(signerId: string): Promise<string> {
  const token = generateToken();
  const expiresAt = getTokenExpiry(7);
  db.prepare('UPDATE signers SET token = ?, token_expires_at = ? WHERE id = ?').run(token, expiresAt, signerId);
  return token;
}

export async function deleteSigner(id: string): Promise<void> {
  db.prepare('DELETE FROM signers WHERE id = ?').run(id);
}
