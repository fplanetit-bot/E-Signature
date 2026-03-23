import { Router, Request, Response, NextFunction } from 'express';
import { getDocumentById, updateDocument } from '../services/documentService';
import { analyzeDocument, detectFields, suggestWorkflow, chatAboutDocument } from '../services/aiService';
import { bulkCreateFields } from '../services/fieldService';
import { listSigners } from '../services/signerService';
import { logAction } from '../services/auditService';
import path from 'path';

const router = Router();

router.post('/analyze/:documentId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const analysis = await analyzeDocument(path.resolve(doc.filepath));
    await updateDocument(doc.id, { aiAnalysis: analysis });
    await logAction(doc.id, 'ai_analysis_run');

    res.json(analysis);
  } catch (err) { next(err); }
});

router.post('/detect-fields/:documentId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const fields = await detectFields(path.resolve(doc.filepath));
    const { signerId, autoCreate } = req.body as { signerId?: string; autoCreate?: boolean };

    if (autoCreate && fields.length > 0) {
      const created = await bulkCreateFields(doc.id, fields, signerId);
      res.json({ detected: fields, created });
    } else {
      res.json({ detected: fields });
    }
  } catch (err) { next(err); }
});

router.post('/suggest-workflow/:documentId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const signers = await listSigners(doc.id);
    const suggestion = await suggestWorkflow(path.resolve(doc.filepath), signers.length);

    res.json(suggestion);
  } catch (err) { next(err); }
});

router.post('/chat', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { documentId, question } = req.body as { documentId: string; question: string };
    if (!documentId || !question) {
      res.status(400).json({ error: 'documentId and question are required' }); return;
    }

    const doc = await getDocumentById(documentId);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }

    const answer = await chatAboutDocument(path.resolve(doc.filepath), question);
    res.json({ answer });
  } catch (err) { next(err); }
});

export default router;
