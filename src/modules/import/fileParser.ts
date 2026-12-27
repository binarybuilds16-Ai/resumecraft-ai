const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB (aligned with storage bucket limit)

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];

export interface ParsedResumeFile {
  fileName: string;
  mimeType: string;
  text: string;
  textHash: string;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function parseUploadedResumeFile(
  file: File,
  onProgress?: (percent: number, stage: string) => void
): Promise<ParsedResumeFile> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File exceeds the 10 MB limit. Please upload a smaller PDF, DOCX, or TXT file.');
  }

  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasAllowedExt) {
    throw new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT file.');
  }

  onProgress?.(15, 'Reading file locally...');
  let extractedText = '';

  if (lowerName.endsWith('.txt')) {
    extractedText = await file.text();
    onProgress?.(85, 'Text extracted');
  } else if (lowerName.endsWith('.docx')) {
    onProgress?.(35, 'Parsing Word document...');
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    extractedText = result.value || '';
    onProgress?.(85, 'DOCX text extracted');
  } else if (lowerName.endsWith('.pdf')) {
    onProgress?.(30, 'Loading PDF text parser...');
    const pdfjs = await import('pdfjs-dist');
    const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdfDoc = await loadingTask.promise;
    try {
      const totalPages = Math.min(pdfDoc.numPages, 20);
      const pageTexts: string[] = [];

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const textContent = await page.getTextContent();
        const line = textContent.items
          .map((it) => ('str' in it ? it.str : ''))
          .join(' ');
        pageTexts.push(line);
        onProgress?.(
          30 + Math.round((pageNum / totalPages) * 55),
          `Reading page ${pageNum} of ${totalPages}...`
        );
      }
      extractedText = pageTexts.join('\n\n');
    } finally {
      await loadingTask.destroy().catch(() => {});
    }
  }

  const normalized = extractedText.replace(/\r\n/g, '\n').trim();
  if (normalized.length < 20) {
    throw new Error(
      'We could not find enough selectable text in this file. If it is a scanned image PDF, paste your resume text directly below.'
    );
  }

  const textHash = await sha256Hex(normalized);
  onProgress?.(100, 'Local parsing complete');

  return {
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    text: normalized,
    textHash,
  };
}
