import {
  HeaderAlignOption,
  PhotoShapeOption,
  ResumeFont,
  SectionKey,
  SpacingOption,
  TemplateId,
} from '../../types/resume';

export type TemplateCategory =
  | 'Minimal'
  | 'Concise'
  | 'Detailed'
  | 'Modern'
  | 'Executive'
  | 'Technical'
  | 'Clinical & Academic'
  | 'With Photo';

export type TemplateLayoutFamily =
  | 'single'
  | 'banner-top'
  | 'sidebar-left'
  | 'sidebar-right'
  | 'split-header'
  | 'compact-grid';

export type SectionHeadingStyle =
  | 'small-caps'
  | 'accent-rule'
  | 'uppercase-rule'
  | 'left-bar'
  | 'boxed'
  | 'subtle-bg';

export interface TemplateTokenDefinition {
  id: TemplateId;
  name: string;
  category: TemplateCategory;
  layout: TemplateLayoutFamily;
  hasPhoto: boolean;
  photoPosition: 'left' | 'right' | 'top' | 'sidebar';
  defaultPhotoShape: PhotoShapeOption;
  audience: string;
  summary: string;
  headerAlign: HeaderAlignOption;
  headerBottomBorder: 'none' | 'thin' | 'strong';
  sectionHeadingStyle: SectionHeadingStyle;
  defaultAccent: string;
  defaultFont: ResumeFont;
  recommendedOrder: SectionKey[];
}

export const RESUME_FONT_OPTIONS: { value: ResumeFont; label: string; group: 'Sans-Serif' | 'Serif' }[] = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Modern Sans)', group: 'Sans-Serif' },
  { value: 'Inter', label: 'Inter (Clean Neutral Sans)', group: 'Sans-Serif' },
  { value: 'IBM Plex Sans', label: 'IBM Plex Sans (Technical Sans)', group: 'Sans-Serif' },
  { value: 'Source Sans 3', label: 'Source Sans 3 (Crisp Editorial Sans)', group: 'Sans-Serif' },
  { value: 'Lato', label: 'Lato (Friendly Corporate Sans)', group: 'Sans-Serif' },
  { value: 'DM Sans', label: 'DM Sans (Geometric Modern Sans)', group: 'Sans-Serif' },
  { value: 'Calibri', label: 'Calibri (Classic Corporate Sans)', group: 'Sans-Serif' },
  { value: 'Trebuchet MS', label: 'Trebuchet MS (Crisp Humanist)', group: 'Sans-Serif' },
  { value: 'Georgia', label: 'Georgia (Editorial Serif)', group: 'Serif' },
  { value: 'Times New Roman', label: 'Times New Roman (Traditional Serif)', group: 'Serif' },
  { value: 'Garamond', label: 'Garamond (Refined Book Serif)', group: 'Serif' },
  { value: 'Lora', label: 'Lora (Contemporary Literary Serif)', group: 'Serif' },
  { value: 'Merriweather', label: 'Merriweather (High-Readability Serif)', group: 'Serif' },
  { value: 'Libre Baskerville', label: 'Libre Baskerville (Classic Print Serif)', group: 'Serif' },
];

export const RESUME_FONT_STACK: Record<ResumeFont, string> = {
  'Plus Jakarta Sans': "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  Inter: "'Inter', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  'IBM Plex Sans': "'IBM Plex Sans', 'Plus Jakarta Sans', 'Helvetica Neue', Arial, sans-serif",
  'Source Sans 3': "'Source Sans 3', 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif",
  Lato: "'Lato', 'Plus Jakarta Sans', 'Helvetica Neue', Arial, sans-serif",
  'DM Sans': "'DM Sans', 'Plus Jakarta Sans', -apple-system, sans-serif",
  Calibri: "Calibri, 'Segoe UI', 'Plus Jakarta Sans', Arial, sans-serif",
  'Trebuchet MS': "'Trebuchet MS', 'Helvetica Neue', Arial, sans-serif",
  Georgia: "Georgia, 'Times New Roman', serif",
  'Times New Roman': "'Times New Roman', Georgia, serif",
  Garamond: "'EB Garamond', Garamond, Georgia, serif",
  Lora: "'Lora', Georgia, serif",
  Merriweather: "'Merriweather', Georgia, serif",
  'Libre Baskerville': "'Libre Baskerville', Georgia, serif",
};

const RESUME_FONTS_STYLESHEET_URL =
  'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Inter:wght@400;500;600;700&family=Lato:ital,wght@0,400;0,700;1,400&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Lora:ital,wght@0,400;0,600;0,700;1,400&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=swap';

/**
 * Loads Google Fonts scoped strictly to resume previews & formatting without
 * altering the website's own locked typography (Fraunces / Plus Jakarta Sans / IBM Plex Mono).
 */
export function ensureResumeFontsLoaded(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('rc-resume-preview-fonts')) return;
  const link = document.createElement('link');
  link.id = 'rc-resume-preview-fonts';
  link.rel = 'stylesheet';
  link.href = RESUME_FONTS_STYLESHEET_URL;
  document.head.appendChild(link);
}

export const TEMPLATE_CATEGORIES: ('All' | TemplateCategory)[] = [
  'All',
  'Minimal',
  'Concise',
  'Detailed',
  'Modern',
  'Executive',
  'Technical',
  'Clinical & Academic',
  'With Photo',
];

export const ORDER_STANDARD: SectionKey[] = [
  'personal',
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
];

export const ORDER_FRESHER: SectionKey[] = [
  'personal',
  'summary',
  'education',
  'projects',
  'skills',
  'internships',
  'certifications',
];

export const ORDER_TECH: SectionKey[] = [
  'personal',
  'summary',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
];

export const ORDER_CLINICAL: SectionKey[] = [
  'personal',
  'summary',
  'certifications',
  'experience',
  'research',
  'skills',
  'education',
  'publications',
];

export const ORDER_ACADEMIC: SectionKey[] = [
  'personal',
  'summary',
  'education',
  'research',
  'publications',
  'experience',
  'achievements',
  'skills',
];

export const ORDER_DETAILED: SectionKey[] = [
  'personal',
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'certifications',
  'achievements',
  'languages',
];

export const SPACING_TOKENS: Record<
  SpacingOption,
  {
    pagePaddingPx: number;
    sectionGapPx: number;
    itemGapPx: number;
    bulletGapPx: number;
    lineHeight: number;
    pdfPaddingPt: number;
    pdfSectionGapPt: number;
    pdfItemGapPt: number;
    docxMarginTwip: number;
  }
> = {
  compact: {
    pagePaddingPx: 28,
    sectionGapPx: 11,
    itemGapPx: 6,
    bulletGapPx: 2,
    lineHeight: 1.32,
    pdfPaddingPt: 20,
    pdfSectionGapPt: 8,
    pdfItemGapPt: 4.5,
    docxMarginTwip: 420,
  },
  normal: {
    pagePaddingPx: 36,
    sectionGapPx: 14,
    itemGapPx: 8,
    bulletGapPx: 3,
    lineHeight: 1.4,
    pdfPaddingPt: 26,
    pdfSectionGapPt: 10.5,
    pdfItemGapPt: 6,
    docxMarginTwip: 540,
  },
  relaxed: {
    pagePaddingPx: 44,
    sectionGapPx: 18,
    itemGapPx: 11,
    bulletGapPx: 4,
    lineHeight: 1.48,
    pdfPaddingPt: 32,
    pdfSectionGapPt: 13.5,
    pdfItemGapPt: 8,
    docxMarginTwip: 660,
  },
};

export const ACCENT_SWATCHES = [
  { label: 'Emerald', value: '#0F6B4F' },
  { label: 'Ink', value: '#14161A' },
  { label: 'Midnight Navy', value: '#1E293B' },
  { label: 'Slate Blue', value: '#1E40AF' },
  { label: 'Ocean Blue', value: '#0369A1' },
  { label: 'Deep Teal', value: '#115E59' },
  { label: 'Indigo', value: '#4F46E5' },
  { label: 'Royal Violet', value: '#6D28D9' },
  { label: 'Burgundy', value: '#7F1D1D' },
  { label: 'Warm Amber', value: '#B45309' },
];
