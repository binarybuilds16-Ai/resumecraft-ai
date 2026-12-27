import {
  createDefaultResume,
  createId,
  PageLimitOption,
  Resume,
  sanitizeExternalUrl,
  TemplateId,
} from '../../types/resume';
import { TEMPLATE_DEFINITIONS } from '../templates/templateConfig';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB (aligned with storage bucket limit)
const MAX_PDF_PAGES = 20;

export type AttachmentKind = 'pdf' | 'docx' | 'txt' | 'image' | 'json';

export interface ExtractedDocumentResult {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  text: string;
  usedOcr: boolean;
  ocrConfidence?: number;
  previewUrl?: string;
  imageBase64?: string;
  imageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  importedResumeJson?: Partial<Resume>;
  warning?: string;
}

export function detectAttachmentKind(file: File): AttachmentKind | null {
  const name = file.name.toLowerCase();
  const mime = file.type.toLowerCase();
  if (name.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (
    name.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (name.endsWith('.txt') || mime === 'text/plain') return 'txt';
  if (name.endsWith('.json') || mime === 'application/json') return 'json';
  if (
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png') ||
    name.endsWith('.webp') ||
    ['image/jpeg', 'image/png', 'image/webp'].includes(mime)
  ) {
    return 'image';
  }
  return null;
}

async function compressImageForVision(
  source: Blob | HTMLCanvasElement,
  maxDim = 1600
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' }> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable in this browser.');

  if (source instanceof HTMLCanvasElement) {
    const maxEdge = Math.max(source.width, source.height);
    if (maxEdge <= 0) throw new Error('Image canvas is empty.');
    const scale = Math.min(1, maxDim / maxEdge);
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  } else {
    const bitmapUrl = URL.createObjectURL(source);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        const timer = window.setTimeout(() => {
          reject(new Error('Image decoding timed out.'));
        }, 15_000);
        el.onload = () => {
          window.clearTimeout(timer);
          resolve(el);
        };
        el.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('Could not decode image file.'));
        };
        el.src = bitmapUrl;
      });
      const maxEdge = Math.max(img.naturalWidth, img.naturalHeight);
      if (maxEdge <= 0) throw new Error('Image has zero dimensions.');
      const scale = Math.min(1, maxDim / maxEdge);
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const base64 = dataUrl.split(',')[1] || '';
  return { dataUrl, base64, mimeType: 'image/jpeg' };
}

function reconstructPdfLines(items: Array<Record<string, unknown>>): string {
  const lines: string[] = [];
  let current = '';
  let lastY: number | null = null;

  for (const item of items) {
    if (!('str' in item) || typeof item.str !== 'string') continue;
    const text = item.str;
    const transform = Array.isArray(item.transform) ? item.transform : null;
    const y = transform && typeof transform[5] === 'number' ? transform[5] : null;
    const jumpedLine = lastY !== null && y !== null && Math.abs(y - lastY) > 4;

    if (jumpedLine && current.trim()) {
      lines.push(current.trim());
      current = '';
    }

    if (text) {
      current += current && !current.endsWith(' ') && !text.startsWith(' ') ? ` ${text}` : text;
    }

    if (item.hasEOL === true) {
      if (current.trim()) lines.push(current.trim());
      current = '';
      lastY = null;
      continue;
    }
    if (y !== null) lastY = y;
  }

  if (current.trim()) lines.push(current.trim());
  return lines.join('\n');
}

function preprocessCanvasForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);

  try {
    const imgData = ctx.getImageData(0, 0, out.width, out.height);
    const d = imgData.data;
    // Grayscale + gentle contrast boost to improve Tesseract accuracy on dim/low-contrast photos
    let minLuma = 255;
    let maxLuma = 0;
    for (let i = 0; i < d.length; i += 4) {
      const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (luma < minLuma) minLuma = luma;
      if (luma > maxLuma) maxLuma = luma;
    }
    const range = Math.max(1, maxLuma - minLuma);
    const stretch = range > 25 && range < 220;
    for (let i = 0; i < d.length; i += 4) {
      const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = stretch ? Math.max(0, Math.min(255, ((luma - minLuma) / range) * 255)) : luma;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Fall back to untouched canvas if pixel read is blocked
  }
  return out;
}

async function runEnglishOcrOnSource(
  source: Blob | HTMLCanvasElement | string,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal,
  existingWorker?: Awaited<ReturnType<typeof import('tesseract.js').createWorker>>
): Promise<{ text: string; confidence: number }> {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  let worker = existingWorker;
  const ownsWorker = !worker;
  if (!worker) {
    onProgress?.(20, 'Loading English OCR engine...');
    const Tesseract = await import('tesseract.js');
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    worker = await Tesseract.createWorker('eng', 1, {
      logger: (msg) => {
        if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
          onProgress?.(
            30 + Math.round(msg.progress * 65),
            `Scanning English text (${Math.round(msg.progress * 100)}%)...`
          );
        }
      },
    });
  }

  try {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const input = source instanceof HTMLCanvasElement ? preprocessCanvasForOcr(source) : source;
    const result = await worker.recognize(input);
    const cleaned = (result.data.text || '').replace(/\r\n/g, '\n').trim();
    const confidence = typeof result.data.confidence === 'number' ? Math.round(result.data.confidence) : 70;
    return { text: cleaned, confidence };
  } finally {
    if (ownsWorker) {
      await worker.terminate();
    }
  }
}

export async function extractDocumentContent(
  file: File,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<ExtractedDocumentResult> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`"${file.name}" exceeds the 10 MB limit. Please upload a smaller file.`);
  }

  const kind = detectAttachmentKind(file);
  if (!kind) {
    throw new Error(
      `Unsupported file format for "${file.name}". Supported formats: PDF, DOCX, TXT, JPEG, PNG, WEBP, or ResumeCraft JSON.`
    );
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  onProgress?.(10, `Opening ${file.name}...`);

  if (kind === 'txt') {
    const text = (await file.text()).replace(/\r\n/g, '\n').trim();
    onProgress?.(100, 'Text loaded');
    return {
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      sizeBytes: file.size,
      kind,
      text,
      usedOcr: false,
    };
  }

  if (kind === 'json') {
    const raw = await file.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error(`"${file.name}" is not valid JSON.`);
    }
    if (parsed && parsed.schema === 'resumecraft.resume.v1' && parsed.resume && typeof parsed.resume === 'object') {
      onProgress?.(100, 'ResumeCraft backup loaded');
      return {
        fileName: file.name,
        mimeType: 'application/json',
        sizeBytes: file.size,
        kind,
        text: raw.slice(0, 12000),
        usedOcr: false,
        importedResumeJson: parsed.resume as Partial<Resume>,
      };
    }
    onProgress?.(100, 'JSON text loaded');
    return {
      fileName: file.name,
      mimeType: 'application/json',
      sizeBytes: file.size,
      kind,
      text: raw.slice(0, 28000),
      usedOcr: false,
    };
  }

  if (kind === 'docx') {
    onProgress?.(30, 'Reading Word document...');
    const mammoth = await import('mammoth');
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    const text = (res.value || '').replace(/\r\n/g, '\n').trim();
    onProgress?.(100, 'Word document extracted');
    return {
      fileName: file.name,
      mimeType: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: file.size,
      kind,
      text,
      usedOcr: false,
      warning: text.length < 20 ? 'Very little text was found inside this DOCX file.' : undefined,
    };
  }

  if (kind === 'image') {
    onProgress?.(15, 'Preparing image for English OCR...');
    const compressed = await compressImageForVision(file, 1600);
    const { text, confidence } = await runEnglishOcrOnSource(compressed.dataUrl, onProgress, signal);
    onProgress?.(100, 'Image scan complete');
    return {
      fileName: file.name,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: file.size,
      kind,
      text,
      usedOcr: true,
      ocrConfidence: confidence,
      previewUrl: compressed.dataUrl,
      imageBase64: compressed.base64,
      imageMimeType: compressed.mimeType,
      warning:
        text.length < 25 || confidence < 60
          ? 'OCR confidence is low or handwriting/lighting was unclear. Review the extracted text or run AI Vision Scan.'
          : undefined,
    };
  }

  // PDF: try fast local text layer first; automatically fall back to English OCR on scanned pages
  onProgress?.(20, 'Reading PDF pages...');
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;
  try {
    const totalPages = Math.min(pdfDoc.numPages, MAX_PDF_PAGES);
    const pageTexts: string[] = [];

    for (let p = 1; p <= totalPages; p++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      const pageText = reconstructPdfLines(content.items as unknown as Array<Record<string, unknown>>);
      pageTexts.push(pageText);
      onProgress?.(
        20 + Math.round((p / totalPages) * 35),
        `Reading PDF page ${p} of ${totalPages}...`
      );
    }

    const selectableText = pageTexts.join('\n\n').replace(/\r\n/g, '\n').trim();
    const avgCharsPerPage = selectableText.length / Math.max(1, totalPages);

    if (avgCharsPerPage >= 45) {
      onProgress?.(100, 'PDF text extracted');
      return {
        fileName: file.name,
        mimeType: 'application/pdf',
        sizeBytes: file.size,
        kind,
        text: selectableText,
        usedOcr: false,
        warning:
          pdfDoc.numPages > MAX_PDF_PAGES
            ? `Processed the first ${MAX_PDF_PAGES} pages of ${pdfDoc.numPages} to keep your browser responsive.`
            : undefined,
      };
    }

    // Scanned PDF detected — render up to first 3 pages and reuse a single English OCR worker
    onProgress?.(55, 'Scanned PDF detected — loading English OCR...');
    const pagesToScan = Math.min(pdfDoc.numPages, 3);
    const ocrTexts: string[] = [];
    let firstPageCompressed: { dataUrl: string; base64: string; mimeType: 'image/jpeg' } | undefined;
    let totalConf = 0;

    const Tesseract = await import('tesseract.js');
    const sharedWorker = await Tesseract.createWorker('eng', 1);
    try {
      for (let p = 1; p <= pagesToScan; p++) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        onProgress?.(
          55 + Math.round(((p - 1) / pagesToScan) * 42),
          `Scanning PDF page ${p} of ${pagesToScan}...`
        );
        const page = await pdfDoc.getPage(p);
        const viewport = page.getViewport({ scale: 1.8 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          if (p === 1) {
            firstPageCompressed = await compressImageForVision(canvas, 1500);
          }
          const { text, confidence } = await runEnglishOcrOnSource(
            canvas,
            undefined,
            signal,
            sharedWorker
          );
          if (text) ocrTexts.push(text);
          totalConf += confidence;
        }
      }
    } finally {
      await sharedWorker.terminate();
    }

    const combinedOcr = ocrTexts.join('\n\n').trim() || selectableText;
    const avgConf = Math.round(totalConf / Math.max(1, pagesToScan));
    onProgress?.(100, 'Scanned PDF OCR complete');

    return {
      fileName: file.name,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      kind,
      text: combinedOcr,
      usedOcr: true,
      ocrConfidence: avgConf,
      previewUrl: firstPageCompressed?.dataUrl,
      imageBase64: firstPageCompressed?.base64,
      imageMimeType: firstPageCompressed?.mimeType,
      warning:
        pdfDoc.numPages > 3
          ? `Scanned first 3 of ${pdfDoc.numPages} pages via English OCR. Review and edit the text below if needed.`
          : combinedOcr.length < 25
            ? 'Could not detect clear text from this scanned PDF. Try AI Vision Scan or paste your details directly.'
            : undefined,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export interface AiResumeDraftResult {
  title: string;
  detectedStage: 'fresher' | 'early_career' | 'experienced' | 'academic' | 'clinical';
  recommendedTemplateId: TemplateId;
  recommendedPageLimit: PageLimitOption;
  personal: {
    fullName: string;
    headline: string;
    email: string;
    phone: string;
    location: string;
    links: { label: string; url: string }[];
  };
  summary: string;
  experience: {
    role: string;
    org: string;
    location: string;
    start: string;
    end: string;
    current: boolean;
    bullets: string[];
  }[];
  internships: {
    role: string;
    org: string;
    location: string;
    start: string;
    end: string;
    current: boolean;
    bullets: string[];
  }[];
  education: {
    degree: string;
    school: string;
    start: string;
    end: string;
    grade: string;
    bullets: string[];
  }[];
  projects: {
    name: string;
    role: string;
    date: string;
    link: string;
    bullets: string[];
  }[];
  skills: { group: string; items: string[] }[];
  certifications: { name: string; issuer: string; date: string; credentialId: string }[];
  achievements: { title: string; subtitle: string; date: string; details: string }[];
  publications: { title: string; subtitle: string; date: string; details: string }[];
  languages: { title: string; subtitle: string }[];
  missingInfo: string[];
}

export function buildResumeObjectFromAiDraft(params: {
  ownerId: string;
  draft: AiResumeDraftResult;
  overrideTemplateId?: TemplateId;
  overridePageLimit?: PageLimitOption;
  targetRole?: string;
}): Resume {
  const chosenTemplate: TemplateId =
    params.overrideTemplateId && TEMPLATE_DEFINITIONS[params.overrideTemplateId]
      ? params.overrideTemplateId
      : TEMPLATE_DEFINITIONS[params.draft.recommendedTemplateId]
        ? params.draft.recommendedTemplateId
        : 'fresher';

  const title =
    params.targetRole?.trim()
      ? `${params.targetRole.trim()} Resume`
      : params.draft.title?.trim() || 'My Resume';

  const resume = createDefaultResume(params.ownerId, chosenTemplate, title.slice(0, 140));
  resume.design.pageLimit = params.overridePageLimit || params.draft.recommendedPageLimit || 1;

  resume.content.personal = {
    fullName: (params.draft.personal?.fullName || '').slice(0, 120),
    headline: (params.draft.personal?.headline || params.targetRole || '').slice(0, 140),
    email: (params.draft.personal?.email || '').slice(0, 254),
    phone: (params.draft.personal?.phone || '').slice(0, 40),
    location: (params.draft.personal?.location || '').slice(0, 120),
    links: (params.draft.personal?.links || [])
      .map((l) => {
        const rawUrl = (l.url || '').trim();
        if (!rawUrl) return null;
        if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(rawUrl)) {
          return { label: (l.label || 'Email').slice(0, 60), url: rawUrl.slice(0, 300) };
        }
        const safe = sanitizeExternalUrl(rawUrl);
        if (!safe) return null;
        return { label: (l.label || 'Link').slice(0, 60), url: safe.slice(0, 300) };
      })
      .filter((l): l is { label: string; url: string } => Boolean(l))
      .slice(0, 6),
  };

  resume.content.summary = (params.draft.summary || '').slice(0, 1200);

  resume.content.experience = (params.draft.experience || []).slice(0, 15).map((e) => ({
    id: createId('exp'),
    role: (e.role || '').slice(0, 120),
    org: (e.org || '').slice(0, 140),
    location: (e.location || '').slice(0, 100),
    start: (e.start || '').slice(0, 30),
    end: (e.end || '').slice(0, 30),
    current: Boolean(e.current),
    bullets: (e.bullets || [])
      .filter((b) => b.trim())
      .slice(0, 10)
      .map((b) => ({ id: createId('bul'), text: b.trim().slice(0, 580) })),
  }));

  resume.content.internships = (params.draft.internships || []).slice(0, 10).map((e) => ({
    id: createId('int'),
    role: (e.role || '').slice(0, 120),
    org: (e.org || '').slice(0, 140),
    location: (e.location || '').slice(0, 100),
    start: (e.start || '').slice(0, 30),
    end: (e.end || '').slice(0, 30),
    current: Boolean(e.current),
    bullets: (e.bullets || [])
      .filter((b) => b.trim())
      .slice(0, 8)
      .map((b) => ({ id: createId('bul'), text: b.trim().slice(0, 580) })),
  }));

  resume.content.education = (params.draft.education || []).slice(0, 8).map((ed) => ({
    id: createId('edu'),
    degree: (ed.degree || '').slice(0, 140),
    school: (ed.school || '').slice(0, 140),
    start: (ed.start || '').slice(0, 30),
    end: (ed.end || '').slice(0, 30),
    grade: (ed.grade || '').slice(0, 40),
    bullets: (ed.bullets || [])
      .filter((b) => b.trim())
      .slice(0, 6)
      .map((b) => ({ id: createId('bul'), text: b.trim().slice(0, 580) })),
  }));

  resume.content.projects = (params.draft.projects || []).slice(0, 10).map((p) => ({
    id: createId('prj'),
    name: (p.name || '').slice(0, 140),
    role: (p.role || '').slice(0, 100),
    date: (p.date || '').slice(0, 40),
    link: p.link?.trim() ? (sanitizeExternalUrl(p.link.trim()) || '').slice(0, 300) : '',
    bullets: (p.bullets || [])
      .filter((b) => b.trim())
      .slice(0, 8)
      .map((b) => ({ id: createId('bul'), text: b.trim().slice(0, 580) })),
  }));

  resume.content.skills = (params.draft.skills || [])
    .filter((s) => s.items && s.items.length > 0)
    .slice(0, 10)
    .map((s) => ({
      id: createId('skl'),
      group: (s.group || 'Skills').slice(0, 80),
      items: s.items.map((it) => it.trim().slice(0, 60)).filter(Boolean).slice(0, 25),
    }));

  resume.content.certifications = (params.draft.certifications || []).slice(0, 15).map((c) => ({
    id: createId('crt'),
    name: (c.name || '').slice(0, 160),
    issuer: (c.issuer || '').slice(0, 120),
    date: (c.date || '').slice(0, 40),
    credentialId: (c.credentialId || '').slice(0, 80),
  }));

  resume.content.achievements = (params.draft.achievements || []).slice(0, 15).map((a) => ({
    id: createId('ach'),
    title: (a.title || '').slice(0, 180),
    subtitle: (a.subtitle || '').slice(0, 160),
    date: (a.date || '').slice(0, 40),
    details: (a.details || '').slice(0, 580),
  }));

  resume.content.publications = (params.draft.publications || []).slice(0, 15).map((p) => ({
    id: createId('pub'),
    title: (p.title || '').slice(0, 180),
    subtitle: (p.subtitle || '').slice(0, 160),
    date: (p.date || '').slice(0, 40),
    details: (p.details || '').slice(0, 580),
  }));

  resume.content.languages = (params.draft.languages || []).slice(0, 10).map((l) => ({
    id: createId('lng'),
    title: (l.title || '').slice(0, 180),
    subtitle: (l.subtitle || '').slice(0, 160),
  }));

  return resume;
}

/**
 * Deterministic local parser fallback so users can ALWAYS generate a structured resume
 * even if AI quota is exhausted or offline (zero invented facts).
 */
export function parseRawTextLocallyToResume(params: {
  ownerId: string;
  rawText: string;
  templateId?: TemplateId;
  pageLimit?: PageLimitOption;
  targetRole?: string;
}): Resume {
  const text = params.rawText.slice(0, 50_000).replace(/\r\n/g, '\n').trim();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 500);
  const contactHeaderSlice = text.slice(0, 4000);

  const emailMatch = contactHeaderSlice.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  // Match realistic phone numbers (>= 7 digits) while rejecting bare year ranges like 2021 - 2025
  const phoneCandidates = contactHeaderSlice.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)\d{3,5}[\s.-]?\d{4,5}/g) || [];
  const phoneMatch = phoneCandidates.find((cand) => {
    const digits = cand.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return false;
    if (/^(19|20)\d{2}[\s.-]+(19|20)\d{2}$/.test(cand.trim())) return false;
    return true;
  });
  const urlMatches = Array.from(new Set(contactHeaderSlice.match(/https?:\/\/[^\s,)]+/gi) || [])).slice(0, 4);

  const isGenericHeader = (s: string) =>
    /^(resume|curriculum\s+vitae|cv|bio[-\s]?data|profile)$/i.test(s.replace(/[^a-z\s-]/gi, '').trim());
  const nameLineIdx = lines.findIndex(
    (l, idx) => idx < 3 && l.length <= 60 && !l.includes('@') && !/^https?:/i.test(l) && !isGenericHeader(l)
  );
  const firstLine = nameLineIdx >= 0 ? lines[nameLineIdx] : '';
  const chosenTemplate: TemplateId =
    params.templateId && TEMPLATE_DEFINITIONS[params.templateId] ? params.templateId : 'fresher';
  const title = params.targetRole?.trim()
    ? `${params.targetRole.trim()} Resume`
    : firstLine
      ? `${firstLine} Resume`
      : 'My Resume';

  const resume = createDefaultResume(params.ownerId, chosenTemplate, title.slice(0, 140));
  if (params.pageLimit) resume.design.pageLimit = params.pageLimit;

  resume.content.personal.fullName = firstLine;
  resume.content.personal.headline = (params.targetRole || '').slice(0, 140);
  resume.content.personal.email = emailMatch?.[0] || '';
  resume.content.personal.phone = phoneMatch?.trim().slice(0, 40) || '';
  resume.content.personal.links = urlMatches.map((url) => ({
    label: url.includes('linkedin') ? 'LinkedIn' : url.includes('github') ? 'GitHub' : 'Link',
    url: url.slice(0, 300),
  }));

  // Partition lines by common section headings (stripping OCR punctuation noise)
  const sectionBuckets: Record<string, string[]> = { intro: [] };
  let activeKey = 'intro';

  for (let i = 0; i < lines.length; i++) {
    if (i === nameLineIdx) continue;
    const line = lines[i];
    const cleanHeader = line.replace(/[:\-–—|_•=]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
    if (cleanHeader.length <= 38) {
      if (/^(summary|objective|career objective|professional summary|profile|about|about me)$/.test(cleanHeader)) {
        activeKey = 'summary';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(experience|work experience|professional experience|work history|employment|career history)$/.test(cleanHeader)) {
        activeKey = 'experience';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(internships?|industrial training)$/.test(cleanHeader)) {
        activeKey = 'internships';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(education|academics?|academic background|qualifications?|education & qualifications?)$/.test(cleanHeader)) {
        activeKey = 'education';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(projects?|key projects|academic projects|selected projects)$/.test(cleanHeader)) {
        activeKey = 'projects';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(skills?|technical skills|core skills|core competencies|key skills)$/.test(cleanHeader)) {
        activeKey = 'skills';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(certifications?|licenses?|courses & certifications)$/.test(cleanHeader)) {
        activeKey = 'certifications';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(achievements?|awards?|honors?|honours?)$/.test(cleanHeader)) {
        activeKey = 'achievements';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(publications?|research papers)$/.test(cleanHeader)) {
        activeKey = 'publications';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
      if (/^(languages?)$/.test(cleanHeader)) {
        activeKey = 'languages';
        sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
        continue;
      }
    }
    sectionBuckets[activeKey] = sectionBuckets[activeKey] || [];
    sectionBuckets[activeKey].push(line);
  }

  const isContactLine = (line: string): boolean => {
    const trimmed = line.trim();
    if (emailMatch && trimmed.includes(emailMatch[0])) return true;
    if (phoneMatch && trimmed.includes(phoneMatch.trim())) return true;
    if (/^https?:\/\/\S+$/i.test(trimmed)) return true;
    return false;
  };
  const summaryLines = sectionBuckets.summary?.length
    ? sectionBuckets.summary
    : sectionBuckets.intro.filter((l) => !isContactLine(l) && l.length > 25).slice(0, 3);
  if (summaryLines.length) {
    resume.content.summary = summaryLines.join(' ').slice(0, 1100);
  }

  if (sectionBuckets.experience?.length) {
    resume.content.experience.push({
      id: createId('exp'),
      role: sectionBuckets.experience[0].replace(/^[-•*]\s*/, '').slice(0, 120),
      org: '',
      start: '',
      end: '',
      bullets: sectionBuckets.experience
        .slice(1)
        .map((b) => ({ id: createId('bul'), text: b.replace(/^[-•*]\s*/, '').slice(0, 550) }))
        .slice(0, 10),
    });
  }

  if (sectionBuckets.internships?.length) {
    resume.content.internships.push({
      id: createId('int'),
      role: sectionBuckets.internships[0].replace(/^[-•*]\s*/, '').slice(0, 120),
      org: '',
      start: '',
      end: '',
      bullets: sectionBuckets.internships
        .slice(1)
        .map((b) => ({ id: createId('bul'), text: b.replace(/^[-•*]\s*/, '').slice(0, 550) }))
        .slice(0, 8),
    });
  }

  if (sectionBuckets.education?.length) {
    resume.content.education.push({
      id: createId('edu'),
      degree: sectionBuckets.education[0].replace(/^[-•*]\s*/, '').slice(0, 140),
      school: (sectionBuckets.education[1] || '').replace(/^[-•*]\s*/, '').slice(0, 140),
      bullets: sectionBuckets.education
        .slice(2)
        .map((b) => ({ id: createId('bul'), text: b.replace(/^[-•*]\s*/, '').slice(0, 550) }))
        .slice(0, 6),
    });
  }

  if (sectionBuckets.projects?.length) {
    resume.content.projects.push({
      id: createId('prj'),
      name: sectionBuckets.projects[0].replace(/^[-•*]\s*/, '').slice(0, 140),
      bullets: sectionBuckets.projects
        .slice(1)
        .map((b) => ({ id: createId('bul'), text: b.replace(/^[-•*]\s*/, '').slice(0, 550) }))
        .slice(0, 8),
    });
  }

  if (sectionBuckets.skills?.length) {
    const tokens = sectionBuckets.skills
      .join(', ')
      .split(/[,|•·]+/)
      .map((s) => s.replace(/^[-*]\s*/, '').trim())
      .filter((s) => s.length > 0 && s.length <= 55);
    if (tokens.length) {
      resume.content.skills.push({
        id: createId('skl'),
        group: 'Core Skills',
        items: Array.from(new Set(tokens)).slice(0, 25),
      });
    }
  }

  if (sectionBuckets.certifications?.length) {
    resume.content.certifications = sectionBuckets.certifications.slice(0, 10).map((c) => ({
      id: createId('crt'),
      name: c.replace(/^[-•*]\s*/, '').slice(0, 160),
    }));
  }

  if (sectionBuckets.achievements?.length) {
    resume.content.achievements = sectionBuckets.achievements.slice(0, 10).map((a) => ({
      id: createId('ach'),
      title: a.replace(/^[-•*]\s*/, '').slice(0, 180),
    }));
  }

  // If no standard headers matched and text was freeform prose, place lines into summary & experience bullets cleanly
  if (
    !resume.content.experience.length &&
    !resume.content.education.length &&
    !resume.content.projects.length &&
    lines.length > 1
  ) {
    resume.content.summary = text.slice(0, 900);
  }

  return resume;
}
