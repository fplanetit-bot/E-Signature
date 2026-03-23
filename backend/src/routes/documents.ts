import { Router, Request, Response, NextFunction } from 'express';
import { upload } from '../middleware/upload';
import {
  createDocument, getDocumentById, listDocuments,
  updateDocument, deleteDocument
} from '../services/documentService';
import { getAuditLogs } from '../services/auditService';
import { logAction } from '../services/auditService';
import path from 'path';
import fs from 'fs';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

const router = Router();

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const docs = await listDocuments({
      status: req.query.status as string | undefined,
      ownerEmail: req.query.ownerEmail as string | undefined,
    });
    res.json(docs);
  } catch (err) { next(err); }
});

router.post('/upload', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }
    const { title, ownerEmail } = req.body as { title?: string; ownerEmail?: string };
    if (!ownerEmail) { res.status(400).json({ error: 'ownerEmail is required' }); return; }
    const doc = await createDocument(req.file, title || req.file.originalname, ownerEmail);
    await logAction(doc.id, 'document_uploaded', { metadata: { filename: doc.filename, ownerEmail } });
    res.status(201).json(doc);
  } catch (err) { next(err); }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    res.json(doc);
  } catch (err) { next(err); }
});

router.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await updateDocument(req.params.id, req.body);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    res.json(doc);
  } catch (err) { next(err); }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    await deleteDocument(req.params.id);
    res.status(204).send();
  } catch (err) { next(err); }
});

router.get('/:id/download', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    res.download(path.resolve(doc.filepath), doc.filename);
  } catch (err) { next(err); }
});

router.get('/:id/download/signed', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    // Fall back to original file for older docs without a signed copy
    const filePath = doc.signedFilepath || doc.filepath;
    if (!filePath || !fs.existsSync(path.resolve(filePath))) {
      res.status(404).json({ error: 'Signed document not found' }); return;
    }
    // If the signed file is a PDF (converted) but original had a different extension, use .pdf
    const baseName = doc.filename.replace(/\.[^.]+$/, '');
    const signedExt = path.extname(filePath).toLowerCase();
    const downloadName = `${baseName}-signed${signedExt}`;
    res.download(path.resolve(filePath), downloadName);
  } catch (err) { next(err); }
});

router.get('/:id/file', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    const filePath = path.resolve(doc.filepath);
    if (!fs.existsSync(filePath)) { res.status(404).json({ error: 'File not found on disk' }); return; }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${doc.filename}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) { next(err); }
});

router.get('/:id/preview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doc = await getDocumentById(req.params.id);
    if (!doc) { res.status(404).json({ error: 'Document not found' }); return; }
    const filePath = path.resolve(doc.filepath);
    if (!fs.existsSync(filePath)) { res.status(404).json({ error: 'File not found' }); return; }

    const ext = path.extname(doc.filename).toLowerCase();

    // PDF — serve inline so browser renders it
    if (ext === '.pdf' || ext === '.txt') {
      const mime = ext === '.pdf' ? 'application/pdf' : 'text/plain';
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Disposition', `inline; filename="${doc.filename}"`);
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // Images — serve inline
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      const mimes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
      res.setHeader('Content-Type', mimes[ext] || 'image/png');
      res.setHeader('Content-Disposition', `inline; filename="${doc.filename}"`);
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // DOCX / DOC — convert to HTML via mammoth
    if (ext === '.docx' || ext === '.doc') {
      const result = await mammoth.convertToHtml({ path: filePath });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(wrapHtml(doc.filename, result.value));
      return;
    }

    // XLSX / XLS — convert to HTML table via SheetJS
    if (ext === '.xlsx' || ext === '.xls') {
      const workbook = XLSX.readFile(filePath);
      let html = '';
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        html += `<h3 style="margin:16px 0 8px;color:#374151;font-family:sans-serif">${sheetName}</h3>`;
        html += XLSX.utils.sheet_to_html(sheet, { id: sheetName });
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(wrapHtml(doc.filename, html, xlsxStyles));
      return;
    }

    // PPTX / PPT — not easily convertible, return a styled info page
    if (ext === '.pptx' || ext === '.ppt') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(wrapHtml(doc.filename, `
        <div style="text-align:center;padding:60px 20px">
          <div style="font-size:64px;margin-bottom:16px">📊</div>
          <p style="color:#6b7280;font-family:sans-serif;font-size:16px">PowerPoint preview is not supported in the browser.</p>
          <a href="/api/documents/${doc.id}/download" style="display:inline-block;margin-top:20px;background:#2563eb;color:#fff;padding:10px 24px;border-radius:6px;text-decoration:none;font-family:sans-serif">Download to View</a>
        </div>
      `));
      return;
    }

    // Fallback
    res.status(415).json({ error: 'Preview not available for this file type' });
  } catch (err) { next(err); }
});

function wrapHtml(title: string, body: string, extraStyles = ''): string {
  return `<!DOCTYPE html><html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 24px; font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #111827; background: #fff; line-height: 1.6; }
    img { max-width: 100%; }
    table { border-collapse: collapse; }
    ${extraStyles}
  </style>
</head>
<body>${body}</body></html>`;
}

const xlsxStyles = `
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 24px; }
  td, th { border: 1px solid #e5e7eb; padding: 6px 10px; }
  tr:first-child td, tr:first-child th { background: #f3f4f6; font-weight: 600; }
  tr:nth-child(even) { background: #f9fafb; }
`;

router.get('/:id/audit', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const logs = await getAuditLogs(req.params.id);
    res.json(logs);
  } catch (err) { next(err); }
});

export default router;
