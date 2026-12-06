import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';

const MAX_TEXT_CHARS = 20_000;

export interface ExtractedDocumentText {
  text: string;
  truncated: boolean;
  kind: 'pdf' | 'docx' | 'doc' | 'image' | 'unknown';
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cap(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_TEXT_CHARS) return { text, truncated: false };
  return { text: text.slice(0, MAX_TEXT_CHARS), truncated: true };
}

export async function extractDocumentText(
  buffer: Buffer,
  mimeType: string,
): Promise<ExtractedDocumentText> {
  let raw = '';
  let kind: ExtractedDocumentText['kind'] = 'unknown';

  if (mimeType === 'application/pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      raw = result.text ?? '';
    } finally {
      await parser.destroy();
    }
    kind = 'pdf';
  } else if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    raw = result.value ?? '';
    kind = 'docx';
  } else if (mimeType === 'application/msword') {
    const result = await mammoth.extractRawText({ buffer });
    raw = result.value ?? '';
    kind = 'doc';
  } else {
    kind = mimeType.startsWith('image/') ? 'image' : 'unknown';
  }

  const cleaned = normalize(raw);
  const { text, truncated } = cap(cleaned);

  return { text, truncated, kind };
}
