import { describe, expect, it } from 'vitest';
import { detectFileKind, MAX_FILE_BYTES, precheckFiles, safeFileName } from './attachments.ts';

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

describe('detectFileKind', () => {
  it('detects JPEG, PNG, WebP and PDF from content', () => {
    expect(detectFileKind(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(detectFileKind(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('png');
    expect(detectFileKind(ascii('RIFF\0\0\0\0WEBPVP8 '))).toBe('webp');
    expect(detectFileKind(ascii('%PDF-1.7\n'))).toBe('pdf');
  });

  it('rejects Word, Excel, zip, HEIC, GIF, text and empty files', () => {
    const zip = bytes(0x50, 0x4b, 0x03, 0x04); // docx / xlsx / pptx are zip files
    const ole = bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1); // .doc / .xls
    const heic = ascii('\0\0\0\x18ftypheic');
    const gif = ascii('GIF89a');
    for (const b of [zip, ole, heic, gif, ascii('hello'), bytes()]) {
      expect(detectFileKind(b)).toBeNull();
    }
  });
});

describe('precheckFiles', () => {
  it('checks count, declared type and size', () => {
    expect(precheckFiles([{ type: 'image/png', size: 10 }])).toBeNull();
    expect(precheckFiles(Array(5).fill({ type: 'image/png', size: 10 }))).toBe('too_many_files');
    expect(precheckFiles([{ type: 'application/msword', size: 10 }])).toBe('unsupported_file_type');
    expect(precheckFiles([{ type: 'application/pdf', size: MAX_FILE_BYTES + 1 }])).toBe('file_too_large');
  });
});

describe('safeFileName', () => {
  it('drops path parts and control characters, and has a default', () => {
    expect(safeFileName('C:\\Users\\me\\通知.pdf', 'pdf')).toBe('通知.pdf');
    expect(safeFileName('../../etc/passwd\n', 'jpeg')).toBe('passwd');
    expect(safeFileName(undefined, 'pdf')).toBe('文件.pdf');
    expect(safeFileName('', 'png')).toBe('图片');
  });
});
