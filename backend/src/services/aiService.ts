import Anthropic from '@anthropic-ai/sdk';
import fs from 'fs';
import path from 'path';
import type { AiAnalysis, DetectedField, WorkflowSuggestion } from '../types';

// pdf-parse has no types, require it
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function extractPdfText(filepath: string): Promise<string> {
  const buffer = fs.readFileSync(filepath);
  const data = await pdfParse(buffer);
  return (data.text as string).slice(0, 8000); // limit tokens
}

export async function analyzeDocument(filepath: string): Promise<AiAnalysis> {
  const text = await extractPdfText(filepath);

  const message = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: `You are an e-signature platform document analysis expert. Analyze this document and return ONLY valid JSON (no markdown, no explanation).

Document text:
${text}

Return JSON matching this exact structure:
{
  "documentType": "string (e.g. NDA, Contract, Invoice, Agreement)",
  "summary": "string (2-3 sentence summary)",
  "detectedFields": [
    {
      "fieldType": "signature|initials|date|text|checkbox",
      "page": 1,
      "x": 10.5,
      "y": 85.2,
      "width": 30.0,
      "height": 5.0,
      "label": "string",
      "confidence": 0.9
    }
  ],
  "suggestedSigners": [
    { "role": "string", "description": "string" }
  ],
  "workflowSuggestion": {
    "type": "sequential|parallel",
    "reason": "string",
    "estimatedCompletionDays": 3
  },
  "riskFlags": ["string"],
  "keyDates": [{ "label": "string", "date": "string" }],
  "confidence": 0.85
}

x, y, width, height are percentages of page dimensions (0-100).
Detect where signatures, initials, and dates are typically needed.`,
      },
    ],
  });

  const content = message.content[0];
  if (content.type !== 'text') throw new Error('Unexpected AI response type');

  let jsonText = content.text.trim();
  // Strip markdown code blocks if present
  if (jsonText.startsWith('```')) {
    jsonText = jsonText.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '');
  }

  return JSON.parse(jsonText) as AiAnalysis;
}

export async function detectFields(filepath: string): Promise<DetectedField[]> {
  const text = await extractPdfText(filepath);

  const message = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `Analyze this document and identify signature fields. Return ONLY a JSON array.

Document text:
${text}

Return JSON array of detected fields:
[
  {
    "fieldType": "signature|initials|date|text|checkbox",
    "page": 1,
    "x": 10.5,
    "y": 85.2,
    "width": 30.0,
    "height": 5.0,
    "label": "string",
    "confidence": 0.9
  }
]

x, y, width, height are percentages of page dimensions (0-100).`,
      },
    ],
  });

  const content = message.content[0];
  if (content.type !== 'text') throw new Error('Unexpected AI response type');

  let jsonText = content.text.trim();
  if (jsonText.startsWith('```')) {
    jsonText = jsonText.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '');
  }

  return JSON.parse(jsonText) as DetectedField[];
}

export async function suggestWorkflow(
  filepath: string,
  signerCount: number
): Promise<WorkflowSuggestion> {
  const text = await extractPdfText(filepath);

  const message = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 512,
    messages: [
      {
        role: 'user',
        content: `Given this document with ${signerCount} signers, suggest a signing workflow. Return ONLY JSON.

Document text:
${text}

Return:
{
  "type": "sequential|parallel",
  "reason": "string",
  "estimatedCompletionDays": 3
}`,
      },
    ],
  });

  const content = message.content[0];
  if (content.type !== 'text') throw new Error('Unexpected AI response type');

  let jsonText = content.text.trim();
  if (jsonText.startsWith('```')) {
    jsonText = jsonText.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '');
  }

  return JSON.parse(jsonText) as WorkflowSuggestion;
}

export async function chatAboutDocument(filepath: string, question: string): Promise<string> {
  const text = await extractPdfText(filepath);

  const message = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 1024,
    system: 'You are an expert document analyst for an e-signature platform. Answer questions about documents concisely and accurately.',
    messages: [
      {
        role: 'user',
        content: `Document content:\n${text}\n\nQuestion: ${question}`,
      },
    ],
  });

  const content = message.content[0];
  if (content.type !== 'text') throw new Error('Unexpected AI response type');
  return content.text;
}
