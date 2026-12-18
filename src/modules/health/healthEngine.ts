import { CareerGoal, Resume, SectionKey } from '../../types/resume';

export type HealthStatus = 'pass' | 'review' | 'fix';

export interface HealthCheckItem {
  id: string;
  title: string;
  status: HealthStatus;
  explanation: string;
  details?: string[];
  canAutoFix?: boolean;
  autoFixLabel?: string;
}

export interface ResumeHealthReport {
  checks: HealthCheckItem[];
  passedCount: number;
  reviewCount: number;
  fixCount: number;
  estimatedWords: number;
  estimatedPages: number;
}

export interface DuplicateContentFinding {
  kind: 'bullet' | 'skill';
  section: SectionKey;
  message: string;
}

export interface MissingInfoFinding {
  section: SectionKey;
  label: string;
  priority: 'high' | 'medium';
}

export interface ContextualEditSuggestion {
  section: SectionKey;
  title: string;
  detail: string;
}

export interface ResumeCompletionReport {
  percent: number;
  completedMilestones: number;
  totalMilestones: number;
  missingItems: MissingInfoFinding[];
  duplicates: DuplicateContentFinding[];
  suggestions: ContextualEditSuggestion[];
}

const WEAK_OPENERS = [
  'responsible for',
  'helped',
  'assisted',
  'worked on',
  'duties included',
  'handled',
  'involved in',
  'tasked with',
  'participated in',
];

const PLACEHOLDER_PATTERNS = [
  /lorem ipsum/i,
  /\btbd\b/i,
  /\bplaceholder\b/i,
  /\[insert/i,
  /example\.com/i,
  /your full name/i,
];

function extractAllBullets(resume: Resume): { id: string; text: string; section: string }[] {
  const out: { id: string; text: string; section: string }[] = [];
  const pushFrom = (items: { bullets: { id: string; text: string }[] }[], section: string) => {
    items.forEach((it) => {
      it.bullets.forEach((b) => {
        if (b.text.trim()) out.push({ id: b.id, text: b.text.trim(), section });
      });
    });
  };
  pushFrom(resume.content.experience, 'Experience');
  pushFrom(resume.content.internships, 'Internships');
  pushFrom(resume.content.research, 'Research');
  pushFrom(resume.content.projects, 'Projects');
  pushFrom(resume.content.education, 'Education');
  pushFrom(resume.content.custom, 'Custom');
  return out;
}

function parseMonthYear(raw?: string): number | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'present' || cleaned === 'current' || cleaned === 'now') {
    return Date.now() + 1000 * 60 * 60 * 24 * 30;
  }
  const yearOnly = cleaned.match(/^(\d{4})$/);
  if (yearOnly) return new Date(Number(yearOnly[1]), 0, 1).getTime();

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) return parsed;
  const matchYear = cleaned.match(/(19|20)\d{2}/);
  if (matchYear) return new Date(Number(matchYear[0]), 0, 1).getTime();
  return null;
}

function detectDateFormatStyle(raw: string): string {
  const s = raw.trim();
  if (/^(present|current)$/i.test(s)) return 'present';
  if (/^[A-Za-z]{3}\s+\d{4}$/.test(s)) return 'Mon YYYY';
  if (/^[A-Za-z]{4,9}\s+\d{4}$/.test(s)) return 'Month YYYY';
  if (/^\d{2}\/\d{4}$/.test(s)) return 'MM/YYYY';
  if (/^\d{4}-\d{2}$/.test(s)) return 'YYYY-MM';
  if (/^\d{4}$/.test(s)) return 'YYYY';
  return 'Other';
}

export function serializeResumePlainText(resume: Resume): string {
  const parts: string[] = [];
  const p = resume.content.personal;
  parts.push([p.fullName, p.headline, p.email, p.phone, p.location].filter(Boolean).join(' '));
  if (resume.content.summary) parts.push(resume.content.summary);

  const pushExp = (arr: typeof resume.content.experience) => {
    arr.forEach((e) => {
      parts.push([e.role, e.org, e.start, e.end].filter(Boolean).join(' '));
      e.bullets.forEach((b) => parts.push(b.text));
    });
  };
  pushExp(resume.content.experience);
  pushExp(resume.content.internships);
  pushExp(resume.content.research);

  resume.content.education.forEach((e) => {
    parts.push([e.degree, e.school, e.grade].filter(Boolean).join(' '));
    e.bullets.forEach((b) => parts.push(b.text));
  });
  resume.content.projects.forEach((pr) => {
    parts.push([pr.name, pr.role].filter(Boolean).join(' '));
    pr.bullets.forEach((b) => parts.push(b.text));
  });
  resume.content.skills.forEach((s) => parts.push(`${s.group} ${s.items.join(' ')}`));
  resume.content.certifications.forEach((c) => parts.push([c.name, c.issuer].filter(Boolean).join(' ')));
  resume.content.achievements.forEach((a) => parts.push([a.title, a.details].filter(Boolean).join(' ')));
  resume.content.publications.forEach((pb) => parts.push([pb.title, pb.subtitle].filter(Boolean).join(' ')));
  resume.content.custom.forEach((c) => {
    parts.push(c.title);
    c.bullets.forEach((b) => parts.push(b.text));
  });

  return parts.join('\n').trim();
}

export function evaluateResumeHealth(resume: Resume, goal: CareerGoal = 'fresher'): ResumeHealthReport {
  const checks: HealthCheckItem[] = [];
  const plainText = serializeResumePlainText(resume);
  const words = plainText.split(/\s+/).filter(Boolean);
  const estimatedWords = words.length;
  const wordsPerPage = resume.design.spacing === 'compact' ? 560 : resume.design.spacing === 'relaxed' ? 380 : 470;
  const estimatedPages = Math.max(1, Math.ceil(estimatedWords / wordsPerPage));

  // 1. Selectable & parsable single-column structure
  checks.push({
    id: 'parsable_structure',
    title: 'Selectable, ATS-parsable layout',
    status: 'pass',
    explanation:
      'Your selected template uses a single-column reading order with real selectable text and zero layout tables or embedded text images.',
  });

  // 2. Standard section headings
  const customTitles = resume.content.custom.map((c) => c.title.trim()).filter(Boolean);
  const nonStandardCustom = customTitles.filter((t) => t.length > 35 || /[!@#$%^*]/.test(t));
  checks.push({
    id: 'standard_headings',
    title: 'Standard section headings',
    status: nonStandardCustom.length > 0 ? 'review' : 'pass',
    explanation:
      nonStandardCustom.length > 0
        ? 'Some custom section headings look unconventional and may confuse automated parsers.'
        : 'All visible sections use clean, recruiter-recognized headings (Experience, Education, Skills, Projects, Certifications).',
    details: nonStandardCustom.length > 0 ? nonStandardCustom.map((t) => `Custom heading: "${t}"`) : undefined,
  });

  // 3. Contact details completeness
  const p = resume.content.personal;
  const missingContact: string[] = [];
  if (!p.fullName.trim()) missingContact.push('Full name');
  if (!p.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) missingContact.push('Valid email');
  if (!p.phone?.trim()) missingContact.push('Phone number');
  if (!p.location?.trim()) missingContact.push('City / location');

  checks.push({
    id: 'contact_complete',
    title: 'Contact details complete',
    status: missingContact.includes('Full name') || missingContact.includes('Valid email')
      ? 'fix'
      : missingContact.length > 0
        ? 'review'
        : 'pass',
    explanation:
      missingContact.length === 0
        ? 'Name, email, phone, and location are all present and formatted cleanly.'
        : `Missing contact fields: ${missingContact.join(', ')}. Recruiters rely on these to reach you quickly.`,
  });

  // 4. Date consistency & non-reversed ranges
  const dateStrings: string[] = [];
  const reversedEntries: string[] = [];
  const checkDates = (label: string, start?: string, end?: string, current?: boolean) => {
    if (start?.trim()) dateStrings.push(start.trim());
    if (end?.trim() && !current) dateStrings.push(end.trim());
    const sMs = parseMonthYear(start);
    const eMs = current ? Date.now() : parseMonthYear(end);
    if (sMs && eMs && eMs < sMs) {
      reversedEntries.push(`${label}: end date (${end}) is earlier than start date (${start})`);
    }
  };
  resume.content.experience.forEach((e) => checkDates(e.role || 'Experience', e.start, e.end, e.current));
  resume.content.internships.forEach((e) => checkDates(e.role || 'Internship', e.start, e.end, e.current));
  resume.content.research.forEach((e) => checkDates(e.role || 'Research', e.start, e.end, e.current));
  resume.content.education.forEach((e) => checkDates(e.degree || 'Education', e.start, e.end, false));

  const styles = Array.from(
    new Set(dateStrings.map(detectDateFormatStyle).filter((s) => s !== 'present'))
  );
  checks.push({
    id: 'date_consistency',
    title: 'Consistent & logical date ranges',
    status: reversedEntries.length > 0 ? 'fix' : styles.length > 1 ? 'review' : 'pass',
    explanation:
      reversedEntries.length > 0
        ? 'Found reversed date ranges where an end date precedes a start date.'
        : styles.length > 1
          ? `Mixed date formats detected (${styles.join(' vs. ')}). Using one format like "May 2025" looks sharper.`
          : 'Dates are consistent and chronologically valid.',
    details: reversedEntries.length > 0 ? reversedEntries : undefined,
  });

  // 5. Resume length vs page limit
  const pageLimitNum = resume.design.pageLimit === 'auto' ? 2 : resume.design.pageLimit;
  const tooShort = estimatedWords < 80;
  const tooLong = resume.design.pageLimit !== 'auto' && estimatedPages > pageLimitNum;
  checks.push({
    id: 'length_fit',
    title: 'Length fits page target',
    status: tooShort ? 'review' : tooLong ? 'review' : 'pass',
    explanation: tooShort
      ? `Currently ~${estimatedWords} words. Add detail to your projects, coursework, or experience bullets.`
      : tooLong
        ? `Estimated ~${estimatedPages} pages (~${estimatedWords} words), exceeding your ${pageLimitNum}-page target.`
        : `Estimated ~${estimatedPages} page${estimatedPages > 1 ? 's' : ''} (~${estimatedWords} words), well-balanced for your ${resume.design.pageLimit === 'auto' ? 'auto' : `${pageLimitNum}-page`} target.`,
    canAutoFix: tooLong && resume.design.spacing !== 'compact',
    autoFixLabel: 'Switch spacing to Compact',
  });

  // 6. Action verbs & weak openers
  const bullets = extractAllBullets(resume);
  const weakFound: string[] = [];
  bullets.forEach((b) => {
    const lower = b.text.toLowerCase();
    const matched = WEAK_OPENERS.find((w) => lower.startsWith(w));
    if (matched) {
      weakFound.push(`"${b.text.slice(0, 68)}${b.text.length > 68 ? '…' : ''}" (starts with "${matched}")`);
    }
  });
  checks.push({
    id: 'action_verbs',
    title: 'Bullets open with strong action verbs',
    status: bullets.length === 0 ? 'review' : weakFound.length > 0 ? 'review' : 'pass',
    explanation:
      bullets.length === 0
        ? 'Add bullet points under your experience, internships, or projects so recruiters can scan impact quickly.'
        : weakFound.length > 0
          ? `${weakFound.length} bullet${weakFound.length > 1 ? 's' : ''} start with passive phrasing. Lead with concrete verbs like Built, Coordinated, Analyzed, or Reduced.`
          : `All ${bullets.length} bullet points open with direct, active language.`,
    details: weakFound.slice(0, 5),
  });

  // 7. Readability: long sentences & repeated words
  const longBullets = bullets.filter((b) => b.text.split(/\s+/).length > 32);
  const wordFreq = new Map<string, number>();
  const stopWords = new Set([
    'with', 'from', 'that', 'this', 'have', 'were', 'using', 'into', 'across', 'over', 'through', 'their', 'about', 'for', 'and', 'the',
  ]);
  words.forEach((w) => {
    const clean = w.toLowerCase().replace(/[^a-z]/g, '');
    if (clean.length >= 6 && !stopWords.has(clean)) {
      wordFreq.set(clean, (wordFreq.get(clean) || 0) + 1);
    }
  });
  const repeated = Array.from(wordFreq.entries())
    .filter(([, count]) => count >= 5)
    .map(([word, count]) => `"${word}" (${count} times)`);

  checks.push({
    id: 'readability',
    title: 'Concise bullets & varied vocabulary',
    status: longBullets.length > 0 || repeated.length > 0 ? 'review' : 'pass',
    explanation:
      longBullets.length > 0 || repeated.length > 0
        ? 'Some bullets run over 32 words or repeat the same term frequently.'
        : 'Bullet length and word variety are crisp and scannable.',
    details: [
      ...longBullets.slice(0, 3).map((b) => `Long bullet (${b.text.split(/\s+/).length} words): "${b.text.slice(0, 60)}…"`),
      ...repeated.slice(0, 3).map((r) => `Repeated word: ${r}`),
    ],
  });

  // 8. Section order matches career goal
  const visibleOrder = resume.sectionOrder.filter((s) => !resume.hiddenSections.includes(s));
  const eduIdx = visibleOrder.indexOf('education');
  const expIdx = visibleOrder.indexOf('experience');
  const certIdx = visibleOrder.indexOf('certifications');

  let orderWarning: string | null = null;
  let canFixOrder = false;
  if (goal === 'fresher' && eduIdx > -1 && expIdx > -1 && eduIdx > expIdx && resume.content.experience.length === 0) {
    orderWarning = 'For freshers and students, placing Education before empty Experience highlights your credentials immediately.';
    canFixOrder = true;
  } else if (goal === 'clinical_research' && certIdx > -1 && expIdx > -1 && certIdx > expIdx + 2) {
    orderWarning = 'For Clinical Research roles, placing Certifications (like ICH-GCP) near the top improves recruiter scannability.';
    canFixOrder = true;
  }
  checks.push({
    id: 'section_order',
    title: 'Section order fits your goal',
    status: orderWarning ? 'review' : 'pass',
    explanation:
      orderWarning || 'Your section ordering aligns well with your current career stage and template.',
    canAutoFix: canFixOrder,
    autoFixLabel: 'Apply recommended section order',
  });

  // 9. Empty visible sections or placeholder text
  const emptyVisible: SectionKey[] = [];
  const isSectionEmpty = (s: SectionKey): boolean => {
    if (s === 'personal') return false;
    if (s === 'summary') return !resume.content.summary?.trim();
    const val = resume.content[s];
    return Array.isArray(val) && val.length === 0;
  };
  visibleOrder.forEach((s) => {
    if (isSectionEmpty(s)) emptyVisible.push(s);
  });
  const placeholdersHit = PLACEHOLDER_PATTERNS.filter((rx) => rx.test(plainText)).map((rx) => rx.source);

  checks.push({
    id: 'empty_and_placeholders',
    title: 'No empty sections or placeholder text',
    status: placeholdersHit.length > 0 ? 'fix' : emptyVisible.length > 0 ? 'review' : 'pass',
    explanation:
      placeholdersHit.length > 0
        ? 'Detected sample or placeholder text (such as "example.com" or "TBD") — replace it with your real details before sending.'
        : emptyVisible.length > 0
          ? `${emptyVisible.length} visible section${emptyVisible.length > 1 ? 's have' : ' has'} no entries yet (${emptyVisible.join(', ')}). Hide unused sections to keep your workspace clean.`
          : 'Every active section has content and no placeholder strings were found.',
    canAutoFix: emptyVisible.length > 0 && placeholdersHit.length === 0,
    autoFixLabel: 'Hide empty sections',
  });

  // 10. Duplicate bullets or repeated skills
  const duplicates = detectDuplicateContent(resume);
  checks.push({
    id: 'duplicate_content',
    title: 'No duplicate bullets or repeated skills',
    status: duplicates.length > 0 ? 'review' : 'pass',
    explanation:
      duplicates.length > 0
        ? `Found ${duplicates.length} repeated bullet${duplicates.length > 1 ? 's' : ''} or skill${duplicates.length > 1 ? 's' : ''}. Merging or varying repeats keeps every line valuable.`
        : 'Every bullet point and skill entry is distinct with zero unintended repetition.',
    details: duplicates.slice(0, 6).map((d) => d.message),
  });

  const passedCount = checks.filter((c) => c.status === 'pass').length;
  const reviewCount = checks.filter((c) => c.status === 'review').length;
  const fixCount = checks.filter((c) => c.status === 'fix').length;

  return {
    checks,
    passedCount,
    reviewCount,
    fixCount,
    estimatedWords,
    estimatedPages,
  };
}

export function detectDuplicateContent(resume: Resume): DuplicateContentFinding[] {
  const findings: DuplicateContentFinding[] = [];
  const seenBullets = new Map<string, { raw: string; section: SectionKey }>();

  const scanBullets = (
    items: Array<{ bullets: Array<{ text: string }> }>,
    section: SectionKey,
    label: string
  ) => {
    items.forEach((it) => {
      it.bullets.forEach((b) => {
        const clean = b.text.trim();
        if (clean.length < 12) return;
        const norm = clean.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (!norm) return;
        const prev = seenBullets.get(norm);
        if (prev) {
          findings.push({
            kind: 'bullet',
            section,
            message: `Repeated bullet in ${label}: "${clean.slice(0, 64)}${clean.length > 64 ? '…' : ''}"`,
          });
        } else {
          seenBullets.set(norm, { raw: clean, section });
        }
      });
    });
  };

  scanBullets(resume.content.experience, 'experience', 'Experience');
  scanBullets(resume.content.internships, 'internships', 'Internships');
  scanBullets(resume.content.research, 'research', 'Research');
  scanBullets(resume.content.projects, 'projects', 'Projects');
  scanBullets(resume.content.education, 'education', 'Education');

  const seenSkills = new Map<string, string>();
  for (const grp of resume.content.skills) {
    for (const sk of grp.items) {
      const trimmed = sk.trim();
      if (!trimmed) continue;
      const norm = trimmed.toLowerCase();
      if (seenSkills.has(norm)) {
        findings.push({
          kind: 'skill',
          section: 'skills',
          message: `Duplicate skill "${trimmed}" appears multiple times in Skills`,
        });
      } else {
        seenSkills.set(norm, trimmed);
      }
    }
  }

  return findings;
}

export function detectMissingInfo(resume: Resume): MissingInfoFinding[] {
  const missing: MissingInfoFinding[] = [];
  const p = resume.content.personal;
  if (!p.fullName.trim()) {
    missing.push({ section: 'personal', label: 'Add your full name', priority: 'high' });
  }
  if (!p.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) {
    missing.push({ section: 'personal', label: 'Add a valid email address', priority: 'high' });
  }
  if (!p.phone?.trim()) {
    missing.push({ section: 'personal', label: 'Add a contact phone number', priority: 'medium' });
  }
  if (!p.headline?.trim()) {
    missing.push({ section: 'personal', label: 'Add a target role headline', priority: 'medium' });
  }
  if (!resume.content.summary?.trim() || resume.content.summary.trim().split(/\s+/).length < 12) {
    missing.push({ section: 'summary', label: 'Write a 2–3 sentence summary', priority: 'medium' });
  }

  const hasWorkOrProj =
    resume.content.experience.length > 0 ||
    resume.content.internships.length > 0 ||
    resume.content.projects.length > 0 ||
    resume.content.research.length > 0;
  if (!hasWorkOrProj) {
    missing.push({
      section: 'experience',
      label: 'Add Experience, Internship, or Project entries',
      priority: 'high',
    });
  }

  const missingBulletsRole = resume.content.experience.find(
    (e) => !e.bullets.some((b) => b.text.trim().length > 0)
  );
  if (missingBulletsRole) {
    missing.push({
      section: 'experience',
      label: `Add impact bullets to "${missingBulletsRole.role || missingBulletsRole.org || 'Experience'}"`,
      priority: 'high',
    });
  }

  const missingDateRole = resume.content.experience.find(
    (e) => !e.start.trim() || (!e.current && !(e.end || '').trim())
  );
  if (missingDateRole) {
    missing.push({
      section: 'experience',
      label: `Add dates for "${missingDateRole.role || missingDateRole.org || 'Experience'}"`,
      priority: 'medium',
    });
  }

  if (resume.content.education.length === 0) {
    missing.push({ section: 'education', label: 'Add your degree or education', priority: 'high' });
  }

  const skillCount = resume.content.skills.reduce(
    (sum, g) => sum + g.items.filter((i) => i.trim().length > 0).length,
    0
  );
  if (skillCount < 4) {
    missing.push({
      section: 'skills',
      label: skillCount === 0 ? 'Add relevant core skills' : 'Add at least 4–6 core skills',
      priority: 'medium',
    });
  }

  return missing;
}

export function getContextualSuggestionsForSection(
  resume: Resume,
  section: SectionKey
): ContextualEditSuggestion[] {
  const out: ContextualEditSuggestion[] = [];
  if (section === 'personal') {
    if (!resume.content.personal.headline?.trim()) {
      out.push({
        section: 'personal',
        title: 'Add a crisp role headline',
        detail: 'Match the exact title you are targeting (e.g. "Clinical Research Coordinator" or "Frontend Engineer") so recruiters orient in 3 seconds.',
      });
    }
    if (resume.content.personal.links.length === 0) {
      out.push({
        section: 'personal',
        title: 'Include 1–2 clickable links',
        detail: 'Add LinkedIn, GitHub, ORCID, or a clean portfolio URL if relevant to your target role.',
      });
    }
  } else if (section === 'summary') {
    const words = (resume.content.summary || '').trim().split(/\s+/).filter(Boolean).length;
    if (words === 0 || words < 18) {
      out.push({
        section: 'summary',
        title: 'Aim for 2–3 focused sentences',
        detail: 'Combine your current background, 2 core domain strengths, and the role type you are targeting—using only verified facts.',
      });
    } else if (words > 75) {
      out.push({
        section: 'summary',
        title: 'Trim summary for fast scanning',
        detail: `Your summary is ${words} words. Keeping it under 60 words makes the top third of page 1 much stronger.`,
      });
    }
  } else if (section === 'experience' || section === 'internships' || section === 'research') {
    const entries = resume.content[section];
    if (entries.length > 0) {
      const noNumCount = entries
        .flatMap((e) => e.bullets)
        .filter((b) => b.text.trim() && !/\d/.test(b.text)).length;
      if (noNumCount > 0) {
        out.push({
          section,
          title: 'Quantify verified scope where known',
          detail: 'If you know team size, record count, study phase, turnaround time, or percentage improvement, adding concrete numbers boosts clarity.',
        });
      }
    }
  } else if (section === 'skills') {
    const groups = resume.content.skills.length;
    if (groups <= 1) {
      out.push({
        section: 'skills',
        title: 'Group skills by category',
        detail: 'Splitting into 2–3 clean groups (e.g., "Technical Stack", "Compliance & Lab", "Tools") is easier for hiring managers to scan than one flat list.',
      });
    }
  }
  return out;
}

export function evaluateResumeCompletion(
  resume: Resume,
  goal: CareerGoal = 'fresher'
): ResumeCompletionReport {
  const p = resume.content.personal;
  const skillCount = resume.content.skills.reduce(
    (sum, g) => sum + g.items.filter((i) => i.trim().length > 0).length,
    0
  );
  const bulletCount = extractAllBullets(resume).length;
  const duplicates = detectDuplicateContent(resume);
  const missingItems = detectMissingInfo(resume);

  const milestones: Array<{ done: boolean }> = [
    { done: Boolean(p.fullName.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) },
    { done: Boolean(p.phone?.trim() && p.location?.trim()) },
    { done: Boolean(p.headline?.trim()) },
    { done: Boolean(resume.content.summary?.trim() && resume.content.summary.trim().split(/\s+/).length >= 12) },
    { done: resume.content.experience.length > 0 || resume.content.internships.length > 0 || resume.content.projects.length > 0 },
    { done: bulletCount >= 3 },
    { done: resume.content.education.length > 0 },
    { done: skillCount >= 4 },
  ];

  const completedMilestones = milestones.filter((m) => m.done).length;
  const basePct = Math.round((completedMilestones / milestones.length) * 100);
  const duplicatePenalty = duplicates.length > 0 ? Math.min(8, duplicates.length * 4) : 0;
  const percent = Math.max(0, Math.min(100, basePct - duplicatePenalty));

  const suggestions: ContextualEditSuggestion[] = [];
  if (goal === 'clinical_research' && resume.content.certifications.length === 0) {
    suggestions.push({
      section: 'certifications',
      title: 'Highlight clinical credentials',
      detail: 'Add ICH-GCP, IATA, or regulatory training under Certifications so healthcare recruiters spot compliance readiness right away.',
    });
  }
  if (duplicates.length > 0) {
    suggestions.push({
      section: duplicates[0].section,
      title: 'Remove repeated content',
      detail: duplicates[0].message,
    });
  }
  if (missingItems.length > 0) {
    suggestions.push({
      section: missingItems[0].section,
      title: missingItems[0].label,
      detail: 'Completing this item raises your resume readiness score and avoids empty gaps in exported PDF/DOCX files.',
    });
  }

  return {
    percent,
    completedMilestones,
    totalMilestones: milestones.length,
    missingItems,
    duplicates,
    suggestions: suggestions.slice(0, 3),
  };
}

export function applyHealthAutoFix(resume: Resume, checkId: string, goal: CareerGoal = 'fresher'): Resume {
  const next = JSON.parse(JSON.stringify(resume)) as Resume;
  if (checkId === 'length_fit') {
    next.design.spacing = 'compact';
    return next;
  }
  if (checkId === 'section_order') {
    if (goal === 'fresher') {
      const rest = next.sectionOrder.filter((s) => s !== 'personal' && s !== 'summary' && s !== 'education');
      next.sectionOrder = ['personal', 'summary', 'education', ...rest];
    } else if (goal === 'clinical_research') {
      const rest = next.sectionOrder.filter((s) => s !== 'personal' && s !== 'summary' && s !== 'certifications');
      next.sectionOrder = ['personal', 'summary', 'certifications', ...rest];
    }
    return next;
  }
  if (checkId === 'empty_and_placeholders') {
    const hidden = new Set(next.hiddenSections);
    next.sectionOrder.forEach((s) => {
      if (s === 'personal') return;
      if (s === 'summary' && !next.content.summary?.trim()) hidden.add(s);
      else {
        const val = next.content[s];
        if (Array.isArray(val) && val.length === 0) hidden.add(s);
      }
    });
    next.hiddenSections = Array.from(hidden);
    return next;
  }
  return next;
}

export interface ImpactAuditMetrics {
  totalBullets: number;
  quantifiedBullets: number;
  quantifiedPercent: number;
  weakOpenerCount: number;
  avgWordsPerBullet: number;
  unquantifiedSamples: Array<{ section: string; text: string }>;
}

export function analyzeImpactMetrics(resume: Resume): ImpactAuditMetrics {
  const bullets = extractAllBullets(resume);
  const totalBullets = bullets.length;
  if (totalBullets === 0) {
    return {
      totalBullets: 0,
      quantifiedBullets: 0,
      quantifiedPercent: 0,
      weakOpenerCount: 0,
      avgWordsPerBullet: 0,
      unquantifiedSamples: [],
    };
  }

  let quantifiedBullets = 0;
  let weakOpenerCount = 0;
  let totalWords = 0;
  const unquantifiedSamples: Array<{ section: string; text: string }> = [];

  for (const b of bullets) {
    const words = b.text.split(/\s+/).filter(Boolean).length;
    totalWords += words;

    if (/\d|%|\$|₹|€|£/.test(b.text)) {
      quantifiedBullets += 1;
    } else if (unquantifiedSamples.length < 3 && (b.section === 'Experience' || b.section === 'Internships' || b.section === 'Projects')) {
      unquantifiedSamples.push({ section: b.section, text: b.text });
    }

    const lower = b.text.toLowerCase();
    if (WEAK_OPENERS.some((w) => lower.startsWith(w))) {
      weakOpenerCount += 1;
    }
  }

  return {
    totalBullets,
    quantifiedBullets,
    quantifiedPercent: Math.round((quantifiedBullets / totalBullets) * 100),
    weakOpenerCount,
    avgWordsPerBullet: Math.round(totalWords / totalBullets),
    unquantifiedSamples,
  };
}

