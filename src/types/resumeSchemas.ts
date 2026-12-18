import { z } from 'zod';

export type Origin = 'user_stated' | 'extracted' | 'ai_suggested';
export type Confidence = 'high' | 'medium' | 'low';
export type ClaimStatus = 'unverified' | 'confirmed';

export type TemplateId =
  // Minimal (5)
  | 'minimal'
  | 'nordic'
  | 'ivory'
  | 'clarity'
  | 'slate'
  // Concise (5)
  | 'concise'
  | 'compact-pro'
  | 'swift'
  | 'crisp'
  | 'pulse'
  // Detailed (5)
  | 'detailed'
  | 'chronicle'
  | 'dossier'
  | 'narrative'
  | 'folio'
  // Modern (7)
  | 'fresher'
  | 'catalyst'
  | 'horizon'
  | 'prism'
  | 'kinetic'
  | 'studio'
  | 'aurora'
  // Executive & Finance (6)
  | 'executive'
  | 'apex'
  | 'summit'
  | 'vanguard'
  | 'meridian'
  | 'heritage'
  // Tech & Engineering (5)
  | 'software'
  | 'vector'
  | 'monolith'
  | 'vertex'
  | 'cobalt'
  // Clinical & Academic (4)
  | 'clinical'
  | 'regulatory'
  | 'academic'
  | 'oxford'
  // With Photo (13)
  | 'portrait-minimal'
  | 'portrait-concise'
  | 'portrait-detailed'
  | 'portrait-executive'
  | 'portrait-sidebar-left'
  | 'portrait-sidebar-right'
  | 'portrait-banner'
  | 'portrait-editorial'
  | 'portrait-modern'
  | 'portrait-tech'
  | 'portrait-clinical'
  | 'portrait-creative'
  | 'portrait-academic';

export const RESUME_FONT_VALUES = [
  'Plus Jakarta Sans',
  'Inter',
  'IBM Plex Sans',
  'Source Sans 3',
  'Lato',
  'DM Sans',
  'Calibri',
  'Trebuchet MS',
  'Georgia',
  'Times New Roman',
  'Garamond',
  'Lora',
  'Merriweather',
  'Libre Baskerville',
] as const;

export type ResumeFont = (typeof RESUME_FONT_VALUES)[number];

export type HeaderAlignOption = 'left' | 'center' | 'right';
export type BodyAlignOption = 'left' | 'justify';
export type PhotoShapeOption = 'circle' | 'rounded' | 'square';
export type SpacingOption = 'compact' | 'normal' | 'relaxed';
export type PageLimitOption = 1 | 2 | 'auto';
export type PaperSizeOption = 'A4' | 'LETTER';
export type ThemePreference = 'light' | 'dark' | 'system';
export type CareerGoal = 'fresher' | 'early_career' | 'clinical_research' | 'switching' | 'academic';

export type ClaimType =
  | 'role'
  | 'education'
  | 'project'
  | 'skill'
  | 'achievement'
  | 'certification'
  | 'publication'
  | 'language'
  | 'other';

export type SectionKey =
  | 'personal'
  | 'summary'
  | 'experience'
  | 'education'
  | 'projects'
  | 'skills'
  | 'certifications'
  | 'achievements'
  | 'languages'
  | 'publications'
  | 'research'
  | 'internships'
  | 'references'
  | 'custom';

export const ALL_SECTION_KEYS: SectionKey[] = [
  'personal',
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
  'achievements',
  'languages',
  'publications',
  'research',
  'internships',
  'references',
  'custom',
];

export const SECTION_LABELS: Record<SectionKey, string> = {
  personal: 'Personal info',
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  projects: 'Projects',
  skills: 'Skills',
  certifications: 'Certifications',
  achievements: 'Achievements',
  languages: 'Languages',
  publications: 'Publications',
  research: 'Research',
  internships: 'Internships',
  references: 'References',
  custom: 'Custom sections',
};

export const safeUrlSchema = z
  .string()
  .max(300)
  .refine(
    (val) => {
      if (!val.trim()) return true;
      try {
        const normalized =
          val.startsWith('http://') || val.startsWith('https://') || val.startsWith('mailto:')
            ? val
            : `https://${val}`;
        const parsed = new URL(normalized);
        return ['http:', 'https:', 'mailto:'].includes(parsed.protocol);
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid http(s) or mailto URL' }
  );

export const bulletSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().max(600),
  original: z.string().max(600).optional(),
  sourceClaimId: z.string().max(128).optional(),
  aiEdited: z.boolean().optional(),
});

export type Bullet = z.infer<typeof bulletSchema>;

export const personalLinkSchema = z.object({
  label: z.string().max(60),
  url: safeUrlSchema,
});

export const personalSchema = z.object({
  fullName: z.string().max(120),
  headline: z.string().max(140).optional(),
  email: z.string().max(254),
  phone: z.string().max(40).optional(),
  location: z.string().max(120).optional(),
  photoUrl: z.string().max(120000).optional(),
  links: z.array(personalLinkSchema).max(6),
});

export const experienceItemSchema = z.object({
  id: z.string().min(1).max(64),
  role: z.string().max(120),
  org: z.string().max(140),
  location: z.string().max(100).optional(),
  start: z.string().max(30),
  end: z.string().max(30).optional(),
  current: z.boolean().optional(),
  bullets: z.array(bulletSchema).max(15),
});

export const educationItemSchema = z.object({
  id: z.string().min(1).max(64),
  degree: z.string().max(140),
  school: z.string().max(140),
  start: z.string().max(30).optional(),
  end: z.string().max(30).optional(),
  grade: z.string().max(40).optional(),
  bullets: z.array(bulletSchema).max(10),
});

export const projectItemSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(140),
  role: z.string().max(100).optional(),
  date: z.string().max(40).optional(),
  link: safeUrlSchema.optional(),
  bullets: z.array(bulletSchema).max(10),
});

export const skillGroupSchema = z.object({
  id: z.string().min(1).max(64),
  group: z.string().max(80),
  items: z.array(z.string().max(60)).max(30),
});

export const certificationItemSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(160),
  issuer: z.string().max(120).optional(),
  date: z.string().max(40).optional(),
  credentialId: z.string().max(80).optional(),
});

export const simpleListItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(180),
  subtitle: z.string().max(160).optional(),
  date: z.string().max(40).optional(),
  details: z.string().max(600).optional(),
});

export const customSectionItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(120),
  bullets: z.array(bulletSchema).max(15),
});

export const resumeContentSchema = z.object({
  personal: personalSchema,
  summary: z.string().max(1200).optional(),
  experience: z.array(experienceItemSchema).max(20),
  education: z.array(educationItemSchema).max(10),
  projects: z.array(projectItemSchema).max(15),
  skills: z.array(skillGroupSchema).max(15),
  certifications: z.array(certificationItemSchema).max(20),
  achievements: z.array(simpleListItemSchema).max(20),
  languages: z.array(simpleListItemSchema).max(15),
  publications: z.array(simpleListItemSchema).max(20),
  research: z.array(experienceItemSchema).max(15),
  internships: z.array(experienceItemSchema).max(15),
  references: z.array(simpleListItemSchema).max(10),
  custom: z.array(customSectionItemSchema).max(10),
});

export type ResumeContent = z.infer<typeof resumeContentSchema>;

export const resumeDesignSchema = z.object({
  font: z.enum(RESUME_FONT_VALUES),
  fontSize: z.number().min(8.5).max(12.5),
  accent: z.string().min(4).max(20),
  spacing: z.enum(['compact', 'normal', 'relaxed']),
  pageLimit: z.union([z.literal(1), z.literal(2), z.literal('auto')]),
  paperSize: z.enum(['A4', 'LETTER']).default('A4'),
  headerAlign: z.enum(['left', 'center', 'right']).optional(),
  bodyAlign: z.enum(['left', 'justify']).optional(),
  boldHeadings: z.boolean().optional(),
  boldTitles: z.boolean().optional(),
  italicSubtitles: z.boolean().optional(),
  underlineHeadings: z.boolean().optional(),
  showPhoto: z.boolean().optional(),
  photoShape: z.enum(['circle', 'rounded', 'square']).optional(),
});

export type ResumeDesign = z.infer<typeof resumeDesignSchema>;

export interface Resume {
  id: string;
  ownerId: string;
  title: string;
  favourite: boolean;
  templateId: TemplateId;
  design: ResumeDesign;
  sectionOrder: SectionKey[];
  hiddenSections: SectionKey[];
  content: ResumeContent;
  jobDescriptionId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ResumeVersion {
  id: string;
  ownerId: string;
  resumeId: string;
  label: string;
  snapshot: Resume;
  createdAt: number;
}

export interface Claim {
  id: string;
  ownerId: string;
  type: ClaimType;
  title: string;
  subtitle?: string;
  dateRange?: string;
  details?: string;
  sourceId?: string;
  sourceName?: string;
  sourceSnippet?: string;
  origin: Origin;
  confidence: Confidence;
  status: ClaimStatus;
  linkedClaimIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SourceDocument {
  id: string;
  ownerId: string;
  fileName: string;
  mimeType: string;
  textHash: string;
  uploadedAt: number;
}

export interface JobMatchRecord {
  id: string;
  ownerId: string;
  resumeId: string;
  title: string;
  company?: string;
  description: string;
  matchPercent: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  createdAt: number;
}

export type ApplicationStatus =
  | 'saved'
  | 'applied'
  | 'interviewing'
  | 'offer'
  | 'rejected'
  | 'withdrawn';

export interface JobApplication {
  id: string;
  ownerId: string;
  company: string;
  role: string;
  location?: string;
  jobUrl?: string;
  status: ApplicationStatus;
  appliedDate?: string;
  deadlineDate?: string;
  reminderNote?: string;
  notes?: string;
  sourceResumeId?: string;
  frozenResume?: Resume;
  frozenAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PortfolioConfig {
  slug: string;
  ownerId: string;
  published: boolean;
  recruiterModeDefault: boolean;
  showEmail: boolean;
  showPhone: boolean;
  accent: string;
  headline?: string;
  bio?: string;
  sourceResumeId?: string;
  resumeSnapshot: Resume;
  createdAt: number;
  updatedAt: number;
}

export type RecruiterPersona = 'hr' | 'technical' | 'domain';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  theme: ThemePreference;
  goal: CareerGoal;
  aiConsent: boolean;
  aiUsageDate?: string;
  aiUsageCount?: number;
  lastResumeId?: string;
  createdAt: number;
  updatedAt: number;
}

export function createId(prefix = 'id'): string {
  const ts = Date.now().toString(36).slice(-4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    const rand = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
    return `${prefix}_${ts}${rand}`;
  }
  const fallback = Math.random().toString(36).slice(2, 12);
  return `${prefix}_${ts}${fallback}`;
}

const DANGEROUS_SCHEME_RE = /^(?:javascript|data|vbscript|file|blob):/i;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

export function sanitizeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.replace(CONTROL_CHARS_RE, '').trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (DANGEROUS_SCHEME_RE.test(trimmed)) return null;

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasExplicitScheme && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(normalized);
    if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password && u.hostname.includes('.')) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizePhotoUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120000) return null;
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')) {
      return u.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeMailtoEmail(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim();
  if (!cleaned || cleaned.length > 254) return null;
  if (!/^[a-zA-Z0-9.!#$%&'*+/=^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function sanitizeHexColor(raw?: string, fallback = '#0F6B4F'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

export function isPhotoTemplateId(templateId: TemplateId): boolean {
  return templateId.startsWith('portrait-');
}

export function getDefaultDesignForTemplate(templateId: TemplateId): ResumeDesign {
  const isPhoto = isPhotoTemplateId(templateId);
  const isSerif = [
    'minimal',
    'ivory',
    'atelier',
    'academic',
    'oxford',
    'executive',
    'heritage',
    'narrative',
    'portrait-editorial',
    'portrait-executive',
  ].includes(templateId);
  const isTech = ['software', 'vector', 'monolith', 'vertex', 'cobalt', 'portrait-tech'].includes(templateId);
  const isCompact = ['concise', 'compact-pro', 'swift', 'crisp', 'pulse', 'portrait-concise'].includes(templateId);
  const isDetailed = ['detailed', 'chronicle', 'dossier', 'narrative', 'folio', 'academic', 'oxford', 'portrait-detailed'].includes(templateId);

  let accent = '#0F6B4F';
  if (['minimal', 'ivory', 'clarity', 'slate', 'academic', 'monolith'].includes(templateId)) accent = '#14161A';
  else if (['software', 'cobalt', 'vertex', 'horizon', 'portrait-tech', 'portrait-banner'].includes(templateId)) accent = '#1E40AF';
  else if (['regulatory', 'meridian', 'oxford', 'portrait-clinical', 'portrait-sidebar-left'].includes(templateId)) accent = '#115E59';
  else if (['executive', 'apex', 'summit', 'vanguard', 'portrait-executive', 'heritage'].includes(templateId)) accent = '#1E293B';
  else if (['prism', 'kinetic', 'studio', 'portrait-creative', 'portrait-modern'].includes(templateId)) accent = '#6D28D9';
  else if (['catalyst', 'portrait-sidebar-right', 'dossier'].includes(templateId)) accent = '#0F766E';
  else if (['chronicle', 'folio', 'portrait-editorial'].includes(templateId)) accent = '#7F1D1D';
  else if (['nordic', 'swift', 'portrait-minimal'].includes(templateId)) accent = '#334155';

  const headerAlign: HeaderAlignOption = [
    'minimal',
    'ivory',
    'academic',
    'oxford',
    'executive',
    'heritage',
    'summit',
    'portrait-editorial',
  ].includes(templateId)
    ? 'center'
    : 'left';

  return {
    font: isSerif ? 'Georgia' : isTech ? 'IBM Plex Sans' : 'Plus Jakarta Sans',
    fontSize: isCompact ? 9.5 : 10,
    accent,
    spacing: isCompact ? 'compact' : isDetailed ? 'normal' : 'normal',
    pageLimit: isDetailed ? 2 : 1,
    paperSize: 'A4',
    headerAlign,
    bodyAlign: 'left',
    boldHeadings: true,
    boldTitles: true,
    showPhoto: isPhoto,
    photoShape: templateId === 'portrait-executive' || templateId === 'portrait-detailed' ? 'rounded' : 'circle',
  };
}
