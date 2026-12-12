import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { DocumentPage, DocumentSourceType } from '../types/assistant';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedDocumentOutput {
  title: string;
  sourceType: DocumentSourceType;
  language: 'ar' | 'en' | 'mixed';
  pages: DocumentPage[];
}

function detectDocLanguage(text: string): 'ar' | 'en' | 'mixed' {
  const hasAr = /[\u0600-\u06FF]/.test(text);
  const hasEn = /[A-Za-z]{3,}/.test(text);
  if (hasAr && hasEn) return 'mixed';
  if (hasEn) return 'en';
  return 'ar';
}

function splitLongTextIntoPages(rawText: string, maxCharsPerPage = 1350): DocumentPage[] {
  const paragraphs = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return [];
  }

  const pages: DocumentPage[] = [];
  let buffer = '';
  let pageNum = 1;

  for (const para of paragraphs) {
    if (buffer.length + para.length + 2 > maxCharsPerPage && buffer.length > 0) {
      pages.push({
        pageNumber: pageNum,
        heading: `القسم ${pageNum}`,
        text: buffer.trim(),
      });
      pageNum += 1;
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n${para}` : para;
    }
  }

  if (buffer.trim()) {
    pages.push({
      pageNumber: pageNum,
      heading: `القسم ${pageNum}`,
      text: buffer.trim(),
    });
  }

  return pages;
}

/**
 * Real browser-side PDF/DOCX/TXT parser:
 * - PDF: uses pdfjs-dist per-page text extraction (never raw PDF-1.7 binary tokens)
 * - DOCX: uses mammoth.extractRawText
 * - TXT/MD: clean UTF-8 paragraph chunking
 */
export async function parseStudyFile(file: File): Promise<ParsedDocumentOutput> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';

  if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    const pdf = await loadingTask.promise;

    const pages: DocumentPage[] = [];
    for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex += 1) {
      const page = await pdf.getPage(pageIndex);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (pageText.length > 0) {
        pages.push({
          pageNumber: pageIndex,
          heading: `صفحة ${pageIndex}`,
          text: pageText,
        });
      }
    }

    if (pages.length === 0) {
      throw new Error(
        `تعذر استخراج نص قابل للقراءة من ملف PDF (${file.name}). قد يكون الملف عبارة عن صور ممسوحة ضوئياً بدون طبقة نصية.`
      );
    }

    const joined = pages.map((p) => p.text).join(' ');
    return {
      title: file.name,
      sourceType: 'pdf',
      language: detectDocLanguage(joined),
      pages,
    };
  }

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    const raw = result.value.trim();
    const pages = splitLongTextIntoPages(raw);
    if (pages.length === 0) {
      throw new Error(`الملف (${file.name}) فارغ أو تعذر استخراج نص DOCX منه.`);
    }
    return {
      title: file.name,
      sourceType: 'docx',
      language: detectDocLanguage(raw),
      pages,
    };
  }

  // TXT / MD / CSV
  const raw = await file.text();
  const pages = splitLongTextIntoPages(raw);
  if (pages.length === 0) {
    throw new Error(`الملف النصي (${file.name}) فارغ.`);
  }
  return {
    title: file.name,
    sourceType: 'txt',
    language: detectDocLanguage(raw),
    pages,
  };
}
