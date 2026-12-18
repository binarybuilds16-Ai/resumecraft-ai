import { Claim, Resume } from '../../types/resume';

export type TruthSeverity = 'clear' | 'review' | 'conflict';

export interface TruthFinding {
  id: string;
  category: 'date_conflict' | 'unsupported_metric' | 'unbacked_skill' | 'unverified_claim';
  severity: TruthSeverity;
  title: string;
  explanation: string;
  items: string[];
}

export interface TruthCheckReport {
  findings: TruthFinding[];
  conflictCount: number;
  reviewCount: number;
  clearCount: number;
}

export interface SkillEvidenceItem {
  skill: string;
  strength: 'strong' | 'supported' | 'unbacked';
  sources: Array<{
    kind: 'Experience' | 'Internship' | 'Research' | 'Project' | 'Certification' | 'Saved History';
    label: string;
  }>;
}

function parseDateRangeMs(raw?: string, isCurrent?: boolean): number | null {
  if (isCurrent) return Date.now();
  if (!raw || !raw.trim()) return null;
  const clean = raw.trim().toLowerCase();
  if (clean === 'present' || clean === 'current' || clean === 'now') return Date.now();
  const yearOnly = clean.match(/^(\d{4})$/);
  if (yearOnly) return new Date(Number(yearOnly[1]), 0, 1).getTime();
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) return parsed;
  const ym = clean.match(/(19|20)\d{2}/);
  if (ym) return new Date(Number(ym[0]), 0, 1).getTime();
  return null;
}

function extractNumbers(text: string): string[] {
  const matches = text.match(/\b\d+(?:,\d{3})*(?:\.\d+)?%?/g) || [];
  return Array.from(new Set(matches.map((m) => m.replace(/,/g, ''))));
}

function containsWholeSkill(haystackLower: string, skill: string): boolean {
  const clean = skill.trim().toLowerCase();
  if (clean.length < 2) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`(?:^|[^a-z0-9+#])${escaped}(?:$|[^a-z0-9+#])`, 'i');
  return rx.test(haystackLower);
}

export function buildSkillEvidenceMap(resume: Resume, claims: Claim[]): SkillEvidenceItem[] {
  const skillMap = new Map<string, string>();
  for (const grp of resume.content.skills) {
    for (const item of grp.items) {
      const trimmed = item.trim();
      if (trimmed && !skillMap.has(trimmed.toLowerCase())) {
        skillMap.set(trimmed.toLowerCase(), trimmed);
      }
    }
  }
  for (const c of claims) {
    if (c.type === 'skill' && c.status === 'confirmed') {
      const trimmed = c.title.trim();
      if (trimmed && !skillMap.has(trimmed.toLowerCase())) {
        skillMap.set(trimmed.toLowerCase(), trimmed);
      }
    }
  }

  const evidenceBuckets: Array<{
    kind: SkillEvidenceItem['sources'][number]['kind'];
    label: string;
    textLower: string;
  }> = [];

  resume.content.experience.forEach((e) => {
    evidenceBuckets.push({
      kind: 'Experience',
      label: `${e.role || 'Role'} · ${e.org || 'Org'}`,
      textLower: [e.role, e.org, ...e.bullets.map((b) => b.text)].join(' ').toLowerCase(),
    });
  });
  resume.content.internships.forEach((e) => {
    evidenceBuckets.push({
      kind: 'Internship',
      label: `${e.role || 'Internship'} · ${e.org || 'Org'}`,
      textLower: [e.role, e.org, ...e.bullets.map((b) => b.text)].join(' ').toLowerCase(),
    });
  });
  resume.content.research.forEach((e) => {
    evidenceBuckets.push({
      kind: 'Research',
      label: `${e.role || 'Research'} · ${e.org || 'Lab'}`,
      textLower: [e.role, e.org, ...e.bullets.map((b) => b.text)].join(' ').toLowerCase(),
    });
  });
  resume.content.projects.forEach((p) => {
    evidenceBuckets.push({
      kind: 'Project',
      label: p.name || 'Project',
      textLower: [p.name, p.role, ...p.bullets.map((b) => b.text)].join(' ').toLowerCase(),
    });
  });
  resume.content.certifications.forEach((c) => {
    evidenceBuckets.push({
      kind: 'Certification',
      label: c.name || 'Certification',
      textLower: [c.name, c.issuer].join(' ').toLowerCase(),
    });
  });
  claims
    .filter((c) => c.status === 'confirmed' && c.type !== 'skill')
    .forEach((c) => {
      evidenceBuckets.push({
        kind: 'Saved History',
        label: `${c.title}${c.subtitle ? ` · ${c.subtitle}` : ''}`,
        textLower: [c.title, c.subtitle, c.details, c.sourceSnippet].filter(Boolean).join(' ').toLowerCase(),
      });
    });

  const results: SkillEvidenceItem[] = [];
  for (const [, displayName] of skillMap) {
    const matchedSources = evidenceBuckets
      .filter((b) => containsWholeSkill(b.textLower, displayName))
      .map((b) => ({ kind: b.kind, label: b.label }));

    // Deduplicate identical labels
    const uniqueSources = matchedSources.filter(
      (s, idx, arr) => arr.findIndex((x) => x.kind === s.kind && x.label === s.label) === idx
    );

    const strength: SkillEvidenceItem['strength'] =
      uniqueSources.length >= 2 ? 'strong' : uniqueSources.length === 1 ? 'supported' : 'unbacked';

    results.push({
      skill: displayName,
      strength,
      sources: uniqueSources,
    });
  }

  const order = { unbacked: 0, supported: 1, strong: 2 };
  return results.sort((a, b) => order[a.strength] - order[b.strength] || a.skill.localeCompare(b.skill));
}

export function runResumeTruthCheck(resume: Resume, claims: Claim[]): TruthCheckReport {
  const findings: TruthFinding[] = [];

  // 1. Timeline & date conflict check (reversed ranges + overlapping experience roles)
  const timelineIssues: string[] = [];
  const checkEntry = (label: string, start?: string, end?: string, current?: boolean) => {
    const s = parseDateRangeMs(start, false);
    const e = parseDateRangeMs(end, current);
    if (s && e && e < s) {
      timelineIssues.push(`Reversed dates in "${label}": ${start} → ${current ? 'Present' : end}`);
    }
    return { label, s, e };
  };

  const expRanges = resume.content.experience.map((e) =>
    checkEntry(`${e.role || 'Role'} at ${e.org || 'Org'}`, e.start, e.end, e.current)
  );
  resume.content.internships.forEach((e) =>
    checkEntry(`${e.role || 'Internship'} at ${e.org || 'Org'}`, e.start, e.end, e.current)
  );
  resume.content.research.forEach((e) =>
    checkEntry(`${e.role || 'Research'} at ${e.org || 'Org'}`, e.start, e.end, e.current)
  );
  resume.content.education.forEach((e) =>
    checkEntry(`${e.degree || 'Education'} at ${e.school || 'School'}`, e.start, e.end, false)
  );

  // Check >45 day overlap between distinct Experience entries
  const OVERLAP_MS = 1000 * 60 * 60 * 24 * 45;
  for (let i = 0; i < expRanges.length; i++) {
    for (let j = i + 1; j < expRanges.length; j++) {
      const a = expRanges[i];
      const b = expRanges[j];
      if (a.s && a.e && b.s && b.e) {
        const overlap = Math.min(a.e, b.e) - Math.max(a.s, b.s);
        if (overlap > OVERLAP_MS) {
          timelineIssues.push(
            `Overlapping experience timelines: "${a.label}" overlaps with "${b.label}". Clarify if part-time or concurrent.`
          );
        }
      }
    }
  }

  findings.push({
    id: 'date_conflict',
    category: 'date_conflict',
    severity: timelineIssues.length > 0 ? 'conflict' : 'clear',
    title: 'Timeline & date consistency',
    explanation:
      timelineIssues.length > 0
        ? 'Detected chronological reversals or overlapping role timelines that recruiters frequently question.'
        : 'All experience, internship, research, and education date ranges are chronological and conflict-free.',
    items: timelineIssues,
  });

  // 2. Numeric claims verified against saved career records
  const confirmedClaimsText = claims
    .filter((c) => c.status === 'confirmed')
    .map((c) => [c.title, c.subtitle, c.dateRange, c.details, c.sourceSnippet].filter(Boolean).join(' '))
    .join('\n');
  const confirmedNumbers = new Set(extractNumbers(confirmedClaimsText));

  const allBullets: Array<{ context: string; text: string; linked: boolean }> = [
    ...resume.content.experience.flatMap((e) =>
      e.bullets.map((b) => ({ context: e.role || e.org || 'Experience', text: b.text, linked: Boolean(b.sourceClaimId) }))
    ),
    ...resume.content.internships.flatMap((e) =>
      e.bullets.map((b) => ({ context: e.role || e.org || 'Internship', text: b.text, linked: Boolean(b.sourceClaimId) }))
    ),
    ...resume.content.projects.flatMap((p) =>
      p.bullets.map((b) => ({ context: p.name || 'Project', text: b.text, linked: Boolean(b.sourceClaimId) }))
    ),
    ...resume.content.research.flatMap((r) =>
      r.bullets.map((b) => ({ context: r.role || r.org || 'Research', text: b.text, linked: Boolean(b.sourceClaimId) }))
    ),
  ];

  const unsupportedMetrics: string[] = [];
  for (const b of allBullets) {
    const nums = extractNumbers(b.text).filter((n) => !/^(19|20)\d{2}$/.test(n)); // exclude calendar years
    if (nums.length === 0) continue;
    if (b.linked) continue;
    const unbacked = nums.filter((n) => !confirmedNumbers.has(n));
    if (unbacked.length > 0) {
      unsupportedMetrics.push(
        `${b.context}: "${b.text.slice(0, 75)}${b.text.length > 75 ? '…' : ''}" (unlinked metrics: ${unbacked.join(', ')})`
      );
    }
  }

  findings.push({
    id: 'unsupported_metric',
    category: 'unsupported_metric',
    severity: unsupportedMetrics.length > 0 ? 'review' : 'clear',
    title: 'Numeric claims backed by saved history',
    explanation:
      unsupportedMetrics.length > 0
        ? 'These bullets include specific metrics not yet linked to an imported source record. Double-check that every number is accurate.'
        : 'Every quantified metric on this resume is verified or has no unverified numbers.',
    items: unsupportedMetrics.slice(0, 6),
  });

  // 3. Unbacked skills check
  const evidenceMap = buildSkillEvidenceMap(resume, claims);
  const unbackedSkills = evidenceMap.filter((s) => s.strength === 'unbacked').map((s) => s.skill);
  findings.push({
    id: 'unbacked_skill',
    category: 'unbacked_skill',
    severity: unbackedSkills.length > 0 ? 'review' : 'clear',
    title: 'Skills evidenced in projects or roles',
    explanation:
      unbackedSkills.length > 0
        ? `${unbackedSkills.length} listed skill${unbackedSkills.length === 1 ? '' : 's'} appear in your Skills list without a supporting mention in Experience, Projects, Internships, or Certifications.`
        : 'Every skill listed in your Skills section is backed by at least one concrete project, role, or certification.',
    items: unbackedSkills.slice(0, 12),
  });

  // 4. Unverified records
  const unverifiedClaims = claims
    .filter((c) => c.status === 'unverified')
    .map((c) => `${c.type}: ${c.title}${c.sourceName ? ` (from ${c.sourceName})` : ''}`);
  findings.push({
    id: 'unverified_claim',
    category: 'unverified_claim',
    severity: unverifiedClaims.length > 0 ? 'review' : 'clear',
    title: 'Imported record review status',
    explanation:
      unverifiedClaims.length > 0
        ? `${unverifiedClaims.length} extracted or suggested item${unverifiedClaims.length === 1 ? '' : 's'} still need your review.`
        : 'All saved career records are confirmed.',
    items: unverifiedClaims.slice(0, 6),
  });

  return {
    findings,
    conflictCount: findings.filter((f) => f.severity === 'conflict').length,
    reviewCount: findings.filter((f) => f.severity === 'review').length,
    clearCount: findings.filter((f) => f.severity === 'clear').length,
  };
}
