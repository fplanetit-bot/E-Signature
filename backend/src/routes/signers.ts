import { Router, Request, Response, NextFunction } from 'express';
import { addSigner, listSigners, updateSigner, deleteSigner } from '../services/signerService';
import { inviteSigner } from '../services/workflowService';
import { getDocumentById } from '../services/documentService';
import { logAction } from '../services/auditService';

const router = Router({ mergeParams: true });

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signers = await listSigners(req.params.id);
    res.json(signers);
  } catch (err) { next(err); }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, orderIndex, message } = req.body as {
      name: string; email: string; orderIndex?: number; message?: string;
    };
    if (!name || !email) { res.status(400).json({ error: 'name and email are required' }); return; }
    const signer = await addSigner(req.params.id, name, email, orderIndex ?? 0, message);
    await logAction(req.params.id, 'signer_added', { signerId: signer.id, metadata: { email } });
    res.status(201).json(signer);
  } catch (err) { next(err); }
});

router.patch('/:signerId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signer = await updateSigner(req.params.signerId, req.body);
    if (!signer) { res.status(404).json({ error: 'Signer not found' }); return; }
    res.json(signer);
  } catch (err) { next(err); }
});

router.delete('/:signerId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deleteSigner(req.params.signerId);
    res.status(204).send();
  } catch (err) { next(err); }
});

router.post('/:signerId/invite', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    await inviteSigner(req.params.signerId, doc.title, doc.ownerEmail);
    res.json({ message: 'Invitation sent' });
  } catch (err) { next(err); }
});

export default router;
