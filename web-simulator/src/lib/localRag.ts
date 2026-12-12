import { RagSearchResult, StudyDocument, VectorChunk } from '../types/assistant';

export const RAG_VECTOR_DIM = 64;

const CROSS_LANGUAGE_CONCEPTS: Array<[string[], string[]]> = [
  [
    ['قاعده', 'قواعد', 'بيانات', 'جداول', 'فهرس', 'تطبيع', 'تخزين'],
    ['database', 'databases', 'dbms', 'sql', 'tables', 'relational', 'btree', 'normalization', 'acid'],
  ],
  [
    ['تشغيل', 'معالج', 'جدوله', 'جمود', 'اختناق', 'ذاكره'],
    ['operating', 'cpu', 'scheduling', 'deadlock', 'circular', 'quantum', 'memory'],
  ],
  [
    ['شبكات', 'شبكه', 'بروتوكول', 'حزم', 'مصافحه'],
    ['network', 'tcp', 'udp', 'handshake', 'packets', 'streaming'],
  ],
  [
    ['محاسبه', 'ميزانيه', 'ماليه', 'مصروفات', 'ادخار'],
    ['accounting', 'budget', 'finance', 'expenses', 'savings'],
  ],
  [
    ['ذكاء', 'اصطناعي', 'نموذج', 'نماذج', 'عصبيه'],
    ['ai', 'artificial', 'intelligence', 'model', 'llm', 'neural', 'gemma', 'qwen'],
  ],
  [
    ['بايثون', 'برمجه', 'كود', 'تطوير'],
    ['python', 'programming', 'tutorial', 'code', 'developer'],
  ],
  [
    ['مستند', 'ملف', 'صفحه', 'محاضره', 'ملخص'],
    ['document', 'file', 'pdf', 'page', 'lecture', 'summary'],
  ],
];

export function normalizeVector(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(-1, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

export function detectLanguage(text: string): 'ar' | 'en' | 'mixed' {
  const hasAr = /[\u0600-\u06FF]/.test(text);
  const hasEn = /[A-Za-z]{2,}/.test(text);
  if (hasAr && hasEn) return 'mixed';
  if (hasEn) return 'en';
  return 'ar';
}

export function normalizeArabicText(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s_.-]/gu, ' ')
    .replace(/[_.-]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'في', 'من', 'على', 'الي', 'عن', 'مع', 'ما', 'هو', 'هي', 'هذا', 'هذه', 'ان',
  'التي', 'الذي', 'متي', 'اين', 'كيف', 'هل', 'و', 'او', 'ثم', 'كان', 'يكون',
  'قبل', 'بعد', 'عند', 'كل', 'تم', 'يتم', 'لقد', 'قد', 'بين', 'عبر', 'ملف', 'ملفاتي',
  'ابحث', 'شرح', 'اشرح', 'صفحه', 'محاضره', 'محاضرتي', 'كتاب', 'موضوع', 'لخص', 'ارفق', 'ارفقته',
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'what', 'when', 'where',
  'how', 'about', 'into', 'your', 'my', 'search', 'find', 'file', 'files', 'explain', 'page',
]);

export function tokenizeText(text: string): string[] {
  const norm = normalizeArabicText(text);
  if (!norm) return [];
  return norm
    .split(' ')
    .map((t) => (t.startsWith('ال') && t.length > 4 ? t.slice(2) : t))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function expandCrossLanguageTokens(tokens: string[]): {
  expanded: string[];
  bridgedTerms: string[];
} {
  const tokenSet = new Set(tokens);
  const bridged = new Set<string>();

  for (const [arGroup, enGroup] of CROSS_LANGUAGE_CONCEPTS) {
    const arHit = arGroup.some((w) => tokenSet.has(w));
    const enHit = enGroup.some((w) => tokenSet.has(w));
    if (arHit) {
      enGroup.forEach((w) => {
        tokenSet.add(w);
        bridged.add(w);
      });
    }
    if (enHit) {
      arGroup.forEach((w) => {
        tokenSet.add(w);
        bridged.add(w);
      });
    }
  }

  return {
    expanded: Array.from(tokenSet),
    bridgedTerms: Array.from(bridged),
  };
}

function fnv1aHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function embedTextLocally(text: string): number[] {
  const vec = new Array<number>(RAG_VECTOR_DIM).fill(0);
  const rawTokens = tokenizeText(text);
  const { expanded } = expandCrossLanguageTokens(rawTokens);

  for (const token of expanded) {
    const weight = rawTokens.includes(token) ? 2.2 : 1.4;
    const idx1 = fnv1aHash(`w:${token}`) % RAG_VECTOR_DIM;
    const sign1 = (fnv1aHash(`s:${token}`) & 1) === 0 ? 1 : -1;
    vec[idx1] += weight * sign1;

    if (token.length >= 3) {
      for (let i = 0; i <= token.length - 3; i++) {
        const tri = token.slice(i, i + 3);
        const idxTri = fnv1aHash(`g:${tri}`) % RAG_VECTOR_DIM;
        const signTri = (fnv1aHash(`gs:${tri}`) & 1) === 0 ? 1 : -1;
        vec[idxTri] += 0.8 * signTri;
      }
    }
  }

  return normalizeVector(vec);
}

/**
 * Format page numbers cleanly for RTL/LTR mixed rendering (e.g. ص 4–15 or ص 12)
 */
export function formatPageRangeLabel(pageNumbers: number[]): string {
  const unique = Array.from(new Set(pageNumbers.filter((n) => n > 0))).sort((a, b) => a - b);
  if (unique.length === 0) return '';
  if (unique.length === 1) return `ص ${unique[0]}`;
  return `ص ${unique[0]}–${unique[unique.length - 1]}`;
}

/**
 * Heading, Paragraph & Page-aware document chunking
 */
export function indexDocumentsToKnowledgeStore(docs: StudyDocument[]): VectorChunk[] {
  const chunks: VectorChunk[] = [];

  for (const doc of docs) {
    for (const page of doc.pages) {
      const fullText = `${doc.title} ${doc.subject} ${page.heading ?? ''} ${page.text}`;
      chunks.push({
        id: `${doc.id}-p${page.pageNumber}`,
        docId: doc.id,
        docTitle: doc.title,
        subject: doc.subject,
        topicId: doc.topicId,
        folder: doc.folder,
        sourceType: doc.sourceType,
        pageNumber: page.pageNumber,
        heading: page.heading,
        text: page.text,
        vector: embedTextLocally(fullText),
      });
    }
  }

  return chunks;
}

/**
 * Hybrid Search Pipeline:
 * 1. Topic / Page filtering
 * 2. Lexical FTS5/BM25 scoring + Cross-Language Arabic/English expansion
 * 3. Semantic Cosine Vector similarity
 * 4. Reranking by exact phrase proximity & density
 */
export function searchKnowledgeHybrid(
  query: string,
  chunks: VectorChunk[],
  options?: {
    topK?: number;
    useEmbeddings?: boolean;
    pageFilter?: number | null;
    topicId?: string | null;
  }
): RagSearchResult[] {
  const topK = options?.topK ?? 3;
  const useEmbeddings = options?.useEmbeddings ?? true;
  const pageFilter = options?.pageFilter ?? null;
  const topicId = options?.topicId ?? null;

  const candidateChunks = topicId
    ? chunks.filter((c) => c.topicId === topicId)
    : chunks;

  const queryVec = useEmbeddings ? embedTextLocally(query) : [];
  const baseTokens = tokenizeText(query);
  const { expanded, bridgedTerms } = expandCrossLanguageTokens(baseTokens);
  const querySet = new Set(expanded);
  const bridgedSet = new Set(bridgedTerms);
  const normQuery = normalizeArabicText(query);

  const scored: RagSearchResult[] = candidateChunks.map((chunk) => {
    const chunkText = `${chunk.docTitle} ${chunk.subject} ${chunk.heading ?? ''} ${chunk.text}`;
    const normChunk = normalizeArabicText(chunkText);
    const chunkTokens = tokenizeText(chunkText);
    const matchedTerms = Array.from(new Set(chunkTokens.filter((t) => querySet.has(t))));
    const crossLanguageMatched = matchedTerms.some((t) => bridgedSet.has(t));

    // Lexical BM25-style score
    const exactPhraseHit = normQuery.length >= 4 && normChunk.includes(normQuery) ? 0.28 : 0;
    const titleBoost = baseTokens.some((t) => normalizeArabicText(chunk.docTitle).includes(t))
      ? 0.14
      : 0;

    const ftsScore =
      baseTokens.length > 0
        ? Math.min(1, matchedTerms.length / Math.max(1, baseTokens.length) + exactPhraseHit + titleBoost)
        : 0;

    const semanticScore = useEmbeddings
      ? Math.max(0, cosineSimilarity(queryVec, chunk.vector))
      : 0;

    const pageBoost = pageFilter !== null && chunk.pageNumber === pageFilter ? 0.38 : 0;

    // Reranking blend: lexical + semantic + exact page/title boost
    const combined = useEmbeddings
      ? Math.min(1, ftsScore * 0.5 + semanticScore * 0.5 + pageBoost)
      : Math.min(1, ftsScore + pageBoost);

    return {
      chunk,
      ftsScore: Number(ftsScore.toFixed(3)),
      semanticScore: Number(semanticScore.toFixed(3)),
      combinedScore: Number(combined.toFixed(3)),
      matchedTerms,
      crossLanguageMatched,
    };
  });

  // Return direct page match even if query only says "اشرح صفحة 12"
  const filtered = scored.filter((r) => {
    if (pageFilter !== null && r.chunk.pageNumber === pageFilter) {
      return r.combinedScore > 0.2 || baseTokens.length === 0;
    }
    return r.combinedScore >= 0.25 || r.matchedTerms.length >= 2;
  });

  return filtered
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, topK);
}
