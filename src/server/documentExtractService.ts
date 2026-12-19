import { extractText } from 'unpdf';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TEXT_EXTENSIONS = new Set(['.txt', '.md', '.csv', '.json']);

export interface ExtractedDocumentResult {
  text: string;
  totalPages: number;
  truncated: boolean;
  warning?: string;
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0) return '';
  return fileName.slice(idx).toLowerCase();
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocumentTextFromBase64(params: {
  fileName: string;
  mimeType?: string;
  base64Data: string;
  maxChars?: number;
}): Promise<ExtractedDocumentResult> {
  const fileName = String(params.fileName || '').trim();
  if (!fileName || fileName.length > 255) {
    const err = new Error('A valid file name is required.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  if (typeof params.base64Data !== 'string' || params.base64Data.length === 0) {
    const err = new Error('File data is required.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  // Strip optional data URL prefix if sent by caller
  const cleanedBase64 = params.base64Data.replace(/^data:[^;]+;base64,/i, '');
  const buffer = Buffer.from(cleanedBase64, 'base64');

  if (buffer.byteLength === 0) {
    const err = new Error('Uploaded file appears to be empty.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  if (buffer.byteLength > MAX_FILE_BYTES) {
    const err = new Error('File exceeds the 10 MB upload limit.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  const ext = getFileExtension(fileName);
  const mime = String(params.mimeType || '').toLowerCase();
  const maxChars = Math.max(500, Math.min(24000, Number(params.maxChars || 24000)));

  const isPdf = ext === '.pdf' || mime === 'application/pdf';
  const isText =
    ALLOWED_TEXT_EXTENSIONS.has(ext) ||
    mime.startsWith('text/') ||
    mime === 'application/json';

  if (!isPdf && !isText) {
    const err = new Error(
      'Unsupported file type. Please upload a PDF (.pdf) or text document (.txt, .md, .csv, .json).'
    );
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  if (isText) {
    const rawText = normalizeExtractedText(buffer.toString('utf8'));
    const truncated = rawText.length > maxChars;
    return {
      text: rawText.slice(0, maxChars),
      totalPages: 1,
      truncated,
      warning:
        rawText.length === 0
          ? 'The uploaded text file contains no readable characters.'
          : truncated
          ? `Document was trimmed to ${maxChars.toLocaleString()} characters to fit course reference limits.`
          : undefined,
    };
  }

  // Verify PDF magic header (%PDF-)
  const headerPrefix = buffer.subarray(0, 16).toString('latin1');
  if (!headerPrefix.includes('%PDF-')) {
    const err = new Error('The uploaded .pdf file is not a valid PDF document.');
    (err as Error & { status?: number }).status = 400;
    throw err;
  }

  try {
    const parsed = await extractText(new Uint8Array(buffer), { mergePages: true });
    const rawText = normalizeExtractedText(
      Array.isArray(parsed.text) ? parsed.text.join('\n\n') : String(parsed.text || '')
    );
    const totalPages = Number(parsed.totalPages || 1);

    if (!rawText) {
      return {
        text: '',
        totalPages,
        truncated: false,
        warning:
          'No selectable text was found in this PDF (it may contain scanned images). Please paste text manually or upload a text-based PDF.',
      };
    }

    const truncated = rawText.length > maxChars;
    return {
      text: rawText.slice(0, maxChars),
      totalPages,
      truncated,
      warning: truncated
        ? `Extracted ${totalPages} page(s); content was trimmed to ${maxChars.toLocaleString()} characters.`
        : undefined,
    };
  } catch (parseErr) {
    console.error('PDF text extraction failed:', parseErr);
    const err = new Error(
      'Unable to read text from this PDF file. Ensure it is not password-protected or corrupted.'
    );
    (err as Error & { status?: number }).status = 400;
    throw err;
  }
}
