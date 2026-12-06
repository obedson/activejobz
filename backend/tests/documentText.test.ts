import { describe, expect, it } from 'vitest';
import PDFDocument from 'pdfkit';
import { extractDocumentText } from '../src/utils/documentText.js';

function buildPdf(text: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(12).text(text);
    doc.end();
  });
}

describe('extractDocumentText', () => {
  it('extracts text from a PDF buffer', async () => {
    const buffer = await buildPdf('Chioma Eze\nSenior Frontend Engineer\nSkills: React, TypeScript');
    const result = await extractDocumentText(buffer, 'application/pdf');
    expect(result.kind).toBe('pdf');
    expect(result.text).toContain('Chioma Eze');
    expect(result.text).toContain('React');
    expect(result.truncated).toBe(false);
  });

  it('truncates very long PDF text at the cap', async () => {
    const buffer = await buildPdf('word '.repeat(12000));
    const result = await extractDocumentText(buffer, 'application/pdf');
    expect(result.kind).toBe('pdf');
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBeLessThanOrEqual(20000);
  });

  it('returns empty text for image files without throwing', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const result = await extractDocumentText(png, 'image/png');
    expect(result.kind).toBe('image');
    expect(result.text).toBe('');
  });

  it('returns unknown for unsupported mime types', async () => {
    const result = await extractDocumentText(Buffer.from('hello'), 'text/plain');
    expect(result.kind).toBe('unknown');
    expect(result.text).toBe('');
  });
});
