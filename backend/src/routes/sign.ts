import { Router, Request, Response, NextFunction } from 'express';
import { getSignerByToken, updateSigner } from '../services/signerService';
import { getDocumentById, updateDocument, getSignedFilePath } from '../services/documentService';
import { listFieldsForSigner, updateField } from '../services/fieldService';
import { saveSignature, embedSignaturesIntoPdf } from '../services/signatureService';
import { logAction } from '../services/auditService';
import { onSignerCompleted } from '../services/workflowService';
import { sendRejectionNotification } from '../services/emailService';
import { isTokenExpired } from '../utils/tokenHelpers';

const router = Router();

router.get('/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signer = await getSignerByToken(req.params.token);
    if (!signer) { res.status(404).json({ error: 'Invalid signing link' }); return; }
    if (signer.tokenExpiresAt && isTokenExpired(signer.tokenExpiresAt)) {
      res.status(410).json({ error: 'Signing link has expired' }); return;
    }
    if (signer.status === 'signed') {
      res.status(409).json({ error: 'Document already signed' }); return;
    }

    const doc = await getDocumentById(signer.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const fields = await listFieldsForSigner(signer.documentId, signer.id);

    res.json({ signer, document: doc, fields });
  } catch (err) { next(err); }
});

router.post('/:token/view', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signer = await getSignerByToken(req.params.token);
    if (!signer) { res.status(404).json({ error: 'Invalid signing link' }); return; }

    if (signer.status === 'invited') {
      await updateSigner(signer.id, { status: 'viewed' });
      await logAction(signer.documentId, 'document_viewed', {
        signerId: signer.id,
        ipAddress: req.ip,
      });
      if ((await getDocumentById(signer.documentId))?.status === 'pending') {
        await updateDocument(signer.documentId, { status: 'in_progress' });
      }
    }

    res.json({ message: 'Recorded' });
  } catch (err) { next(err); }
});

router.post('/:token/submit', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signer = await getSignerByToken(req.params.token);
    if (!signer) { res.status(404).json({ error: 'Invalid signing link' }); return; }
    if (signer.tokenExpiresAt && isTokenExpired(signer.tokenExpiresAt)) {
      res.status(410).json({ error: 'Signing link has expired' }); return;
    }

    const doc = await getDocumentById(signer.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const { signatures } = req.body as {
      signatures: { fieldId: string; dataUrl: string; type: string; fontFamily?: string; value?: string }[];
    };

    for (const sig of signatures) {
      await saveSignature(signer.id, doc.id, sig.dataUrl, sig.type as 'drawn' | 'typed' | 'uploaded', sig.fieldId, sig.fontFamily);
      if (sig.value) {
        await updateField(sig.fieldId, { value: sig.value });
      }
    }

    // For PDF: embed signatures now. For non-PDF: conversion to PDF happens at completion.
    const ext = doc.filename.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'pdf') {
      const outputPath = getSignedFilePath(doc.id);
      await embedSignaturesIntoPdf(doc.filepath, doc.id, outputPath);
      await updateDocument(doc.id, { signedFilepath: outputPath });
    }

    await updateSigner(signer.id, {
      status: 'signed',
      signedAt: new Date().toISOString(),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    await logAction(doc.id, 'document_signed', { signerId: signer.id, ipAddress: req.ip ?? undefined });
    await onSignerCompleted(doc.id, signer.id, doc.title, doc.ownerEmail);

    res.json({ message: 'Document signed successfully' });
  } catch (err) { next(err); }
});

router.post('/:token/reject', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signer = await getSignerByToken(req.params.token);
    if (!signer) { res.status(404).json({ error: 'Invalid signing link' }); return; }

    const { reason } = req.body as { reason?: string };

    const doc = await getDocumentById(signer.documentId);

    await updateSigner(signer.id, {
      status: 'rejected',
      rejectedAt: new Date().toISOString(),
      rejectionReason: reason,
    });

    await updateDocument(signer.documentId, { status: 'rejected' });
    await logAction(signer.documentId, 'document_rejected', { signerId: signer.id, metadata: { reason } });

    // Notify owner that signer rejected
    if (doc) {
      sendRejectionNotification(doc.ownerEmail, signer.name, doc.title, doc.id, reason).catch(console.error);
    }

    res.json({ message: 'Document rejected' });
  } catch (err) { next(err); }
});

export default router;
