import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { isSupportedFile, resolveMimeType, verifyFileMagicBytes } from '../src/middleware/upload.js';
import { deleteObject, getObject, putObject, uploadDir } from '../src/utils/storage.js';

describe('storage adapter (local driver)', () => {
  const keys: string[] = [];
  const pdf = Buffer.from('%PDF-1.4\n% test payload');

  afterEach(async () => {
    for (const key of keys.splice(0)) {
      await deleteObject(key).catch(() => {});
    }
  });

  it('stores, reads and deletes a file', async () => {
    const key = await putObject(pdf, 'application/pdf', '.pdf', 7);
    keys.push(key);
    expect(key).toMatch(/\.pdf$/);
    expect(fs.existsSync(`${uploadDir}/${key}`)).toBe(true);

    const buffer = await getObject(key);
    expect(buffer.equals(pdf)).toBe(true);

    await deleteObject(key);
    keys.splice(keys.indexOf(key), 1);
    await expect(getObject(key)).rejects.toThrow('File is no longer available');
  });

  it('reports a missing file as no longer available', async () => {
    await expect(getObject('')).rejects.toThrow('File is no longer available');
  });
});

describe('verifyFileMagicBytes', () => {
  it('accepts a real PDF header', () => {
    expect(verifyFileMagicBytes(Buffer.from('%PDF-1.7\n'), 'application/pdf')).toBe(true);
  });

  it('rejects a mismatched payload', () => {
    expect(verifyFileMagicBytes(Buffer.from('not a pdf'), 'application/pdf')).toBe(false);
  });

  it('rejects a payload that is too short', () => {
    expect(verifyFileMagicBytes(Buffer.from('PD'), 'application/pdf')).toBe(false);
  });

  it('accepts a real PNG header', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(verifyFileMagicBytes(png, 'image/png')).toBe(true);
  });

  it('accepts a real DOCX zip header', () => {
    const docx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]);
    expect(
      verifyFileMagicBytes(
        docx,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ),
    ).toBe(true);
  });
});

describe('resolveMimeType', () => {
  it('infers canonical MIME type when mobile browsers report empty or generic types', () => {
    const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    expect(resolveMimeType('', 'Enugu_Staff_CV.docx')).toBe(docxMime);
    expect(resolveMimeType('application/octet-stream', 'Enugu_Staff_CV.docx')).toBe(docxMime);
    expect(resolveMimeType('application/zip', 'Enugu_Staff_CV.docx')).toBe(docxMime);
    expect(resolveMimeType('', 'resume.pdf')).toBe('application/pdf');
    expect(resolveMimeType('image/jpg', 'photo.jpg')).toBe('image/jpeg');
    expect(isSupportedFile('', 'Enugu_Staff_CV.docx')).toBe(true);
  });

  it('rejects unsupported extensions and mismatched MIME types', () => {
    expect(resolveMimeType('', 'script.exe')).toBeNull();
    expect(resolveMimeType('image/png', 'resume.pdf')).toBeNull();
    expect(resolveMimeType('application/pdf', 'malware.docx')).toBeNull();
    expect(isSupportedFile('image/png', 'resume.pdf')).toBe(false);
  });
});