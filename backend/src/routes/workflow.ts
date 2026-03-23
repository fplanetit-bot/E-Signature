import { Router, Request, Response, NextFunction } from 'express';
import { getDocumentById } from '../services/documentService';
import { listSigners } from '../services/signerService';
import { startWorkflow, cancelWorkflow } from '../services/workflowService';

const router = Router();

router.post('/:documentId/send', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    if (!['draft', 'pending'].includes(doc.status)) {
      res.status(409).json({ error: `Document is already ${doc.status}` }); return;
    }

    await startWorkflow(doc.id, doc.ownerEmail, doc.title);
    res.json({ message: 'Workflow started, invitations sent' });
  } catch (err) { next(err); }
});

router.post('/:documentId/cancel', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    await cancelWorkflow(doc.id);
    res.json({ message: 'Workflow cancelled' });
  } catch (err) { next(err); }
});

router.get('/:documentId/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const signers = await listSigners(doc.id);
    const total = signers.length;
    const signed = signers.filter(s => s.status === 'signed').length;
    const rejected = signers.filter(s => s.status === 'rejected').length;
    const pending = signers.filter(s => ['pending', 'invited', 'viewed'].includes(s.status)).length;

    res.json({
      documentStatus: doc.status,
      progress: { total, signed, rejected, pending },
      signers,
    });
  } catch (err) { next(err); }
});

export default router;
