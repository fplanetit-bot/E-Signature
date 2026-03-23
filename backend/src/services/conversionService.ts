import path from 'path';
import fs from 'fs';
import puppeteer from 'puppeteer';
import { PDFDocument } from 'pdf-lib';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { listFields } from './fieldService';
import { getSignaturesForDocument } from './signatureService';
import type { SignatureField } from '../types';

const SIGNED_DIR = path.join(__dirname, '../../signed');
if (!fs.existsSync(SIGNED_DIR)) fs.mkdirSync(SIGNED_DIR, { recursive: true });

function getExt(filename: string): string {
  return filename.split('.').pop()?.toLowerCase() ?? '';
}

/**
 * Convert a document to a signed PDF with signature overlays embedded.
 * For PDF documents, use embedSignaturesIntoPdf from signatureService instead.
 */
export async function convertDocumentToPdfWithSignatures(
  documentId: string,
  filepath: string,
  filename: string,
  outputPath: string
): Promise<void> {
  const ext = getExt(filename);

  // Gather fields + signatures from DB
  const fields = await listFields(documentId);
  const signatures = await getSignaturesForDocument(documentId);
  const sigByField: Record<string, { dataUrl: string; type: string; value?: string }> = {};
  for (const sig of signatures) {
    if (sig.fieldId) sigByField[sig.fieldId] = sig;
  }

  // Images — embed into PDF then overlay text/signature as image
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    await imageFileToPdf(filepath, ext, outputPath);
    return;
  }

  // DOCX / DOC
  if (ext === 'docx' || ext === 'doc') {
    const { value: body } = await mammoth.convertToHtml({ path: filepath });
    const html = wrapHtml(filename, body);
    await htmlWithSignaturesToPdf(html, fields, sigByField, outputPath);
    return;
  }

  // XLSX / XLS
  if (ext === 'xlsx' || ext === 'xls') {
    const workbook = XLSX.readFile(filepath);
    let body = '';
    for (const name of workbook.SheetNames) {
      body += `<h2 style="font-family:sans-serif;margin:16px 0 8px">${name}</h2>`;
      body += XLSX.utils.sheet_to_html(workbook.Sheets[name], { id: name });
    }
    const html = wrapHtml(filename, body, xlsxStyles);
    await htmlWithSignaturesToPdf(html, fields, sigByField, outputPath);
    return;
  }

  // TXT
  if (ext === 'txt') {
    const text = fs.readFileSync(filepath, 'utf8');
    const body = `<pre style="white-space:pre-wrap;font-family:monospace;font-size:13px">${escapeHtml(text)}</pre>`;
    const html = wrapHtml(filename, body);
    await htmlWithSignaturesToPdf(html, fields, sigByField, outputPath);
    return;
  }

  throw new Error(`Conversion not supported for: .${ext}`);
}

// ── Core: load HTML in puppeteer, inject sig overlays, print to PDF ──────────

async function htmlWithSignaturesToPdf(
  html: string,
  fields: SignatureField[],
  sigByField: Record<string, { dataUrl: string; type: string; value?: string }>,
  outputPath: string
): Promise<void> {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 900, height: 1200 });
    await page.setContent(html, { waitUntil: 'networkidle0' });

    // Get the full rendered document height
    const totalHeight: number = await page.evaluate(
      () => document.documentElement.scrollHeight
    );

    // Build overlay elements for each field that has a value or signature
    for (const field of fields) {
      const sig = sigByField[field.id];
      const value = field.value || sig?.dataUrl;
      if (!value) continue;

      if ((field.fieldType === 'signature' || field.fieldType === 'initials') && sig?.dataUrl) {
        // Inject signature image
        await page.evaluate(
          ({ x, y, w, h, dataUrl }: { x: number; y: number; w: number; h: number; dataUrl: string }) => {
            const img = document.createElement('img');
            img.src = dataUrl;
            img.style.cssText = [
              'position:absolute',
              `left:${x}%`,
              `top:${y * document.documentElement.scrollHeight / 100}px`,
              `width:${w}%`,
              `height:${h * document.documentElement.scrollHeight / 100}px`,
              'object-fit:contain',
              'z-index:9999',
              'pointer-events:none',
            ].join(';');
            document.body.style.position = 'relative';
            document.body.appendChild(img);
          },
          { x: field.x, y: field.y, w: field.width, h: field.height, dataUrl: sig.dataUrl }
        );
      } else if (field.fieldType === 'text' || field.fieldType === 'date') {
        const text = field.value ?? '';
        if (!text) continue;
        await page.evaluate(
          ({ x, y, w, h, text, totalH }: { x: number; y: number; w: number; h: number; text: string; totalH: number }) => {
            const div = document.createElement('div');
            div.textContent = text;
            div.style.cssText = [
              'position:absolute',
              `left:${x}%`,
              `top:${y * totalH / 100}px`,
              `width:${w}%`,
              `height:${h * totalH / 100}px`,
              'font-size:12px',
              'font-family:Arial,sans-serif',
              'display:flex',
              'align-items:center',
              'z-index:9999',
              'pointer-events:none',
            ].join(';');
            document.body.style.position = 'relative';
            document.body.appendChild(div);
          },
          { x: field.x, y: field.y, w: field.width, h: field.height, text, totalH: totalHeight }
        );
      }
    }

    // Print as one long page matching the rendered document height so field
    // percentages map exactly to the same visual positions the signer saw.
    await page.pdf({
      path: outputPath,
      width: '900px',
      height: `${totalHeight + 48}px`,
      margin: { top: '0', bottom: '0', left: '0', right: '0' },
      printBackground: true,
    });
  } finally {
    await browser.close();
  }
}

// ── Image → single-page PDF ───────────────────────────────────────────────────

async function imageFileToPdf(filepath: string, ext: string, outputPath: string): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const imgBytes = fs.readFileSync(filepath);
  const image = ext === 'png'
    ? await pdfDoc.embedPng(imgBytes)
    : await pdfDoc.embedJpg(imgBytes);
  const { width, height } = image.scale(1);
  const page = pdfDoc.addPage([width, height]);
  page.drawImage(image, { x: 0, y: 0, width, height });
  fs.writeFileSync(outputPath, await pdfDoc.save());
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function wrapHtml(title: string, body: string, extraStyles = ''): string {
  return `<!DOCTYPE html><html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 24px; font-family: Arial, Helvetica, sans-serif; font-size: 13px; color: #111827; line-height: 1.6; }
    img { max-width: 100%; }
    table { border-collapse: collapse; }
    ${extraStyles}
  </style>
</head>
<body>${body}</body></html>`;
}

const xlsxStyles = `
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px; }
  td, th { border: 1px solid #e5e7eb; padding: 5px 8px; }
  tr:first-child td, tr:first-child th { background: #f3f4f6; font-weight: 600; }
  tr:nth-child(even) { background: #f9fafb; }
`;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
