import { ALL_SECTION_KEYS, PageLimitOption, PaperSizeOption, Resume, SectionKey } from '../../types/resume';

export type RegionalPresetId = 'us_ca' | 'india' | 'uk_eu' | 'dach';

export interface RegionalPreset {
  id: RegionalPresetId;
  label: string;
  regionTag: string;
  paperSize: PaperSizeOption;
  pageLimit: PageLimitOption;
  dateFormat: 'mon_yyyy' | 'mm_yyyy';
  dateExample: string;
  guidance: string;
  preferredOrder: SectionKey[];
}

export const REGIONAL_PRESETS: Record<RegionalPresetId, RegionalPreset> = {
  us_ca: {
    id: 'us_ca',
    label: 'US & Canada',
    regionTag: 'US Letter · 1 Page · Mon YYYY',
    paperSize: 'LETTER',
    pageLimit: 1,
    dateFormat: 'mon_yyyy',
    dateExample: 'Jun 2024',
    guidance: 'US Letter paper, 1-page concise format, impact-led experience first, no photo or personal demographics.',
    preferredOrder: [
      'personal',
      'summary',
      'experience',
      'projects',
      'education',
      'skills',
      'internships',
      'research',
      'certifications',
      'publications',
      'achievements',
      'languages',
      'references',
      'custom',
    ],
  },
  india: {
    id: 'india',
    label: 'India',
    regionTag: 'A4 · 1 Page · Mon YYYY',
    paperSize: 'A4',
    pageLimit: 1,
    dateFormat: 'mon_yyyy',
    dateExample: 'Jun 2024',
    guidance: 'A4 format highlighting Education, Internships, Projects, and Skills cleanly for campus & early-career hiring.',
    preferredOrder: [
      'personal',
      'summary',
      'education',
      'internships',
      'experience',
      'projects',
      'skills',
      'certifications',
      'achievements',
      'research',
      'publications',
      'languages',
      'references',
      'custom',
    ],
  },
  uk_eu: {
    id: 'uk_eu',
    label: 'UK & Europe',
    regionTag: 'A4 · 2 Pages · Mon YYYY',
    paperSize: 'A4',
    pageLimit: 2,
    dateFormat: 'mon_yyyy',
    dateExample: 'Jun 2024',
    guidance: 'Standard A4 2-page CV convention with Personal Profile (Summary), Experience, Education, Skills, and Languages.',
    preferredOrder: [
      'personal',
      'summary',
      'experience',
      'education',
      'projects',
      'skills',
      'languages',
      'certifications',
      'internships',
      'research',
      'publications',
      'achievements',
      'references',
      'custom',
    ],
  },
  dach: {
    id: 'dach',
    label: 'Germany / DACH',
    regionTag: 'A4 · 2 Pages · MM/YYYY',
    paperSize: 'A4',
    pageLimit: 2,
    dateFormat: 'mm_yyyy',
    dateExample: '06/2024',
    guidance: 'Structured Lebenslauf convention: A4, consistent MM/YYYY dates, reverse-chronological career and academic sections.',
    preferredOrder: [
      'personal',
      'summary',
      'experience',
      'internships',
      'education',
      'research',
      'skills',
      'languages',
      'certifications',
      'projects',
      'publications',
      'achievements',
      'references',
      'custom',
    ],
  },
};

export const ALL_REGIONAL_PRESET_IDS: RegionalPresetId[] = ['us_ca', 'india', 'uk_eu', 'dach'];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function formatSingleDateToken(raw: string, format: 'mon_yyyy' | 'mm_yyyy'): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(present|current|now|ongoing|heute)$/i.test(trimmed)) {
    return 'Present';
  }
  // Year-only stays year-only (never invent a month)
  if (/^\d{4}$/.test(trimmed)) {
    return trimmed;
  }

  let monthNum: number | null = null;
  let year: string | null = null;

  // Match "MM/YYYY" or "M/YYYY" or "MM.YYYY"
  const slashMatch = trimmed.match(/^(\d{1,2})[/.](\d{4})$/);
  if (slashMatch) {
    const m = Number(slashMatch[1]);
    if (m >= 1 && m <= 12) {
      monthNum = m;
      year = slashMatch[2];
    }
  }

  // Match "YYYY-MM" or "YYYY/MM"
  if (!year) {
    const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})$/);
    if (isoMatch) {
      const m = Number(isoMatch[2]);
      if (m >= 1 && m <= 12) {
        year = isoMatch[1];
        monthNum = m;
      }
    }
  }

  // Match "Mon YYYY" or "Month YYYY"
  if (!year) {
    const wordMatch = trimmed.match(/^([A-Za-z]+)\.?\s+(\d{4})$/);
    if (wordMatch) {
      const mapped = MONTH_MAP[wordMatch[1].toLowerCase()];
      if (mapped) {
        monthNum = mapped;
        year = wordMatch[2];
      }
    }
  }

  if (!year || !monthNum) {
    return trimmed;
  }

  if (format === 'mm_yyyy') {
    return `${String(monthNum).padStart(2, '0')}/${year}`;
  }
  return `${MONTHS_SHORT[monthNum - 1]} ${year}`;
}

export function normalizeDateForRegion(
  rawDate: string | undefined,
  format: 'mon_yyyy' | 'mm_yyyy'
): string {
  if (!rawDate) return '';
  const trimmed = rawDate.trim();
  if (!trimmed) return '';

  // Handle ranges like "Jan 2023 – Jun 2024" or "2023-01 - Present"
  const rangeParts = trimmed.split(/\s*(?:–|—|\s-\s|\sto\s)\s*/i);
  if (rangeParts.length === 2) {
    const left = formatSingleDateToken(rangeParts[0], format);
    const right = formatSingleDateToken(rangeParts[1], format);
    return `${left} – ${right}`;
  }

  return formatSingleDateToken(trimmed, format);
}

export function adaptResumeForRegion(resume: Resume, regionId: RegionalPresetId): Resume {
  const preset = REGIONAL_PRESETS[regionId];
  const next: Resume = JSON.parse(JSON.stringify(resume)) as Resume;

  next.design.paperSize = preset.paperSize;
  next.design.pageLimit = preset.pageLimit;

  // Build ordered section list ensuring all known keys stay intact
  const existingSet = new Set<SectionKey>(next.sectionOrder);
  const ordered: SectionKey[] = [];
  for (const key of preset.preferredOrder) {
    if (existingSet.has(key) || ALL_SECTION_KEYS.includes(key)) {
      ordered.push(key);
    }
  }
  for (const key of next.sectionOrder) {
    if (!ordered.includes(key)) ordered.push(key);
  }
  next.sectionOrder = ordered;

  const fmt = preset.dateFormat;

  next.content.experience = next.content.experience.map((item) => ({
    ...item,
    start: normalizeDateForRegion(item.start, fmt),
    end: item.end ? normalizeDateForRegion(item.end, fmt) : item.end,
  }));

  next.content.internships = next.content.internships.map((item) => ({
    ...item,
    start: normalizeDateForRegion(item.start, fmt),
    end: item.end ? normalizeDateForRegion(item.end, fmt) : item.end,
  }));

  next.content.research = next.content.research.map((item) => ({
    ...item,
    start: normalizeDateForRegion(item.start, fmt),
    end: item.end ? normalizeDateForRegion(item.end, fmt) : item.end,
  }));

  next.content.education = next.content.education.map((item) => ({
    ...item,
    start: item.start ? normalizeDateForRegion(item.start, fmt) : item.start,
    end: item.end ? normalizeDateForRegion(item.end, fmt) : item.end,
  }));

  next.content.projects = next.content.projects.map((item) => ({
    ...item,
    date: item.date ? normalizeDateForRegion(item.date, fmt) : item.date,
  }));

  next.content.certifications = next.content.certifications.map((item) => ({
    ...item,
    date: item.date ? normalizeDateForRegion(item.date, fmt) : item.date,
  }));

  next.content.achievements = next.content.achievements.map((item) => ({
    ...item,
    date: item.date ? normalizeDateForRegion(item.date, fmt) : item.date,
  }));

  next.content.publications = next.content.publications.map((item) => ({
    ...item,
    date: item.date ? normalizeDateForRegion(item.date, fmt) : item.date,
  }));

  next.updatedAt = Date.now();
  return next;
}
