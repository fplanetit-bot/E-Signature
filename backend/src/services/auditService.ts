import { v4 as uuidv4 } from 'uuid';
import db from '../config/database';
import type { AuditLog } from '../types';

function rowToLog(row: Record<string, unknown>): AuditLog {
  return {
    id: row.id as string,
    documentId: row.document_id as string,
    signerId: row.signer_id as string | undefined,
    action: row.action as string,
    metadata: row.metadata ? JSON.parse(row.metadata as string) : undefined,
    ipAddress: row.ip_address as string | undefined,
    createdAt: row.created_at as string,
  };
}

export async function logAction(
  documentId: string,
  action: string,
  options?: {
    signerId?: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }
): Promise<void> {
  const id = uuidv4();
  db.prepare(`
    INSERT INTO audit_logs (id, document_id, signer_id, action, metadata, ip_address)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    id,
    documentId,
    options?.signerId ?? null,
    action,
    options?.metadata ? JSON.stringify(options.metadata) : null,
    options?.ipAddress ?? null
  );
}

export async function getAuditLogs(documentId: string): Promise<AuditLog[]> {
  const rows = db
    .prepare('SELECT * FROM audit_logs WHERE document_id = ? ORDER BY created_at ASC')
    .all(documentId) as Record<string, unknown>[];
  return rows.map(rowToLog);
}
