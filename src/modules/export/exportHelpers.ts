import { Resume, ResumeFont, SectionKey } from '../../types/resume';

export const SIDEBAR_SECTIONS = new Set<SectionKey>([
  'skills',
  'certifications',
  'languages',
  'achievements',
  'references',
]);

export const SERIF_RESUME_FONTS = new Set<ResumeFont>([
  'Georgia',
  'Times New Roman',
  'Garamond',
  'Lora',
  'Merriweather',
  'Libre Baskerville',
]);

export function safeFileName(title: string, ext: string): string {
  const clean = title
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${clean || 'ResumeCraft_Resume'}.${ext}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function getContactBits(resume: Resume): string[] {
  const { personal } = resume.content;
  return [
    personal.email,
    personal.phone,
    personal.location,
    ...personal.links
      .filter((l) => l.label.trim() || l.url.trim())
      .map((l) => l.label.trim() || l.url.replace(/^https?:\/\//, '')),
  ].filter((v): v is string => Boolean(v));
}

export function getDocxFontName(font: Resume['design']['font']): string {
  switch (font) {
    case 'Georgia':
      return 'Georgia';
    case 'Times New Roman':
      return 'Times New Roman';
    case 'Garamond':
    case 'Libre Baskerville':
      return 'Garamond';
    case 'Lora':
    case 'Merriweather':
      return 'Georgia';
    case 'Trebuchet MS':
      return 'Trebuchet MS';
    case 'Lato':
      return 'Lato';
    case 'Source Sans 3':
    case 'Inter':
    case 'IBM Plex Sans':
    case 'DM Sans':
    case 'Calibri':
    case 'Plus Jakarta Sans':
    default:
      return 'Calibri';
  }
}

export function hasVisibleSectionContent(resume: Resume, key: SectionKey): boolean {
  if (key === 'personal') return false;
  if (resume.hiddenSections.includes(key)) return false;
  const { content } = resume;
  if (key === 'summary') return Boolean(content.summary?.trim());
  if (key === 'skills') {
    return content.skills.some((g) => g.group.trim() || g.items.some((i) => i.trim()));
  }
  const arr = content[key];
  return Array.isArray(arr) && arr.length > 0;
}

export function dataUrlToImageBytes(
  dataUrl: string | null
): { bytes: Uint8Array; type: 'jpg' | 'png' } | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const mimeSubtype = match[1].toLowerCase();
  if (mimeSubtype === 'webp') return null;
  try {
    const bin = atob(match[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return { bytes, type: mimeSubtype === 'png' ? 'png' : 'jpg' };
  } catch {
    return null;
  }
}

export function mixHexWithWhite(hex: string, alpha = 0.08): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 15;
  const g = parseInt(full.slice(2, 4), 16) || 107;
  const b = parseInt(full.slice(4, 6), 16) || 79;
  const mr = Math.round(255 * (1 - alpha) + r * alpha);
  const mg = Math.round(255 * (1 - alpha) + g * alpha);
  const mb = Math.round(255 * (1 - alpha) + b * alpha);
  return [mr, mg, mb].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
