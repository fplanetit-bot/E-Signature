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
  ipAddress?: string;
  userAgent?: string;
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

export interface Signature {
  id: string;
  signerId: string;
  documentId: string;
  fieldId?: string;
  type: SignatureType;
  dataUrl: string;
  filepath?: string;
  fontFamily?: string;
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

export interface SuggestedSigner {
  role: string;
  description: string;
}

export interface WorkflowSuggestion {
  type: 'sequential' | 'parallel';
  reason: string;
  estimatedCompletionDays: number;
}

export interface AiAnalysis {
  documentType: string;
  summary: string;
  detectedFields: DetectedField[];
  suggestedSigners: SuggestedSigner[];
  workflowSuggestion: WorkflowSuggestion;
  riskFlags: string[];
  keyDates: { label: string; date: string }[];
  confidence: number;
}
