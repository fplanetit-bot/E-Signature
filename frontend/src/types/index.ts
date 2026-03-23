export type DocumentStatus = 'draft' | 'pending' | 'in_progress' | 'completed' | 'rejected' | 'expired';
export type SignerStatus = 'pending' | 'invited' | 'viewed' | 'signed' | 'rejected' | 'expired';
export type FieldType = 'signature' | 'initials' | 'date' | 'text' | 'checkbox';
export type SignatureType = 'drawn' | 'typed' | 'uploaded';

export interface Document {
  id: string;
  title: string;
  filename: string;
  filepath: string;
  filesize: number;
  pageCount?: number;
  status: DocumentStatus;
  ownerEmail: string;
  signedFilepath?: string;
  aiAnalysis?: AiAnalysis;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Signer {
  id: string;
  documentId: string;
  name: string;
  email: string;
  orderIndex: number;
  status: SignerStatus;
  token?: string;
  tokenExpiresAt?: string;
  message?: string;
  signedAt?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface SignatureField {
  id: string;
  documentId: string;
  signerId?: string;
  fieldType: FieldType;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
  required: boolean;
  aiDetected: boolean;
  value?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  documentId: string;
  signerId?: string;
  action: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface DetectedField {
  fieldType: FieldType;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  confidence: number;
}

export interface AiAnalysis {
  documentType: string;
  summary: string;
  detectedFields: DetectedField[];
  suggestedSigners: { role: string; description: string }[];
  workflowSuggestion: { type: 'sequential' | 'parallel'; reason: string; estimatedCompletionDays: number };
  riskFlags: string[];
  keyDates: { label: string; date: string }[];
  confidence: number;
}

export interface WorkflowStatus {
  documentStatus: DocumentStatus;
  progress: { total: number; signed: number; rejected: number; pending: number };
  signers: Signer[];
}
