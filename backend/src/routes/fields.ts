import { Router, Request, Response, NextFunction } from 'express';
import { createField, listFields, updateField, deleteField, bulkCreateFields } from '../services/fieldService';

const router = Router({ mergeParams: true });

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fields = await listFields(req.params.id);
    res.json(fields);
  } catch (err) { next(err); }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const field = await createField(req.params.id, req.body);
    res.status(201).json(field);
  } catch (err) { next(err); }
});

router.post('/bulk', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { fields, signerId } = req.body as { fields: Parameters<typeof bulkCreateFields>[1]; signerId?: string };
    const created = await bulkCreateFields(req.params.id, fields, signerId);
    res.status(201).json(created);
  } catch (err) { next(err); }
});

router.patch('/:fieldId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const field = await updateField(req.params.fieldId, req.body);
    if (!field) { res.status(404).json({ error: 'Field not found' }); return; }
    res.json(field);
  } catch (err) { next(err); }
});

router.delete('/:fieldId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deleteField(req.params.fieldId);
    res.status(204).send();
  } catch (err) { next(err); }
});

export default router;
