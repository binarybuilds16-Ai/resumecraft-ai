import crypto from 'node:crypto';
import { isSafeExternalUrl } from './security.ts';

export interface ImportedClaimPreview {
  type:
    | 'role'
    | 'education'
    | 'project'
    | 'skill'
    | 'achievement'
    | 'certification'
    | 'publication'
    | 'language'
    | 'other';
  title: string;
  subtitle: string;
  dateRange: string;
  details: string;
  sourceSnippet: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface ExternalProfileImportResult {
  personal: {
    fullName: string;
    email: string;
    phone: string;
    location: string;
  };
  rawText: string;
  claims: ImportedClaimPreview[];
  questions: string[];
  sourceMeta: {
    fileName: string;
    mimeType: string;
    textHash: string;
  };
}

export interface ImporterOutcome {
  status: number;
  payload:
    | { ok: true; result: ExternalProfileImportResult }
    | { ok: false; code: string; message: string };
}

const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const ORCID_ID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

export function normalizeGithubUsername(input: string): string | null {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '');
  if (!GITHUB_USERNAME_RE.test(cleaned)) return null;
  return cleaned;
}

export function normalizeOrcidId(input: string): string | null {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\/(?:www\.)?orcid\.org\//i, '')
    .replace(/\/+$/, '')
    .toUpperCase();
  if (!ORCID_ID_RE.test(cleaned)) return null;
  return cleaned;
}

const MAX_UPSTREAM_BYTES = 512 * 1024; // 512 KB cap per upstream response

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

async function readBoundedJson<T>(res: Response, maxBytes = MAX_UPSTREAM_BYTES): Promise<T> {
  const contentLength = Number(res.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('RESPONSE_TOO_LARGE');
  }
  const reader = res.body?.getReader();
  if (!reader) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('RESPONSE_TOO_LARGE');
    }
    return JSON.parse(text) as T;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('RESPONSE_TOO_LARGE');
    }
    chunks.push(value);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(text) as T;
}

function formatYearMonth(year?: string | null, month?: string | null): string {
  if (!year) return '';
  if (!month) return year;
  const idx = Number(month) - 1;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return idx >= 0 && idx < 12 ? `${months[idx]} ${year}` : year;
}

interface GithubUserJson {
  login?: string;
  name?: string | null;
  bio?: string | null;
  location?: string | null;
  email?: string | null;
  html_url?: string;
  public_repos?: number;
}

interface GithubRepoJson {
  name: string;
  fork?: boolean;
  description?: string | null;
  language?: string | null;
  topics?: string[];
  stargazers_count?: number;
  html_url?: string;
  created_at?: string;
  pushed_at?: string;
}

export async function fetchGithubClaims(rawUsername: unknown): Promise<ImporterOutcome> {
  if (typeof rawUsername !== 'string') {
    return {
      status: 400,
      payload: { ok: false, code: 'INVALID_USERNAME', message: 'Provide a valid GitHub username.' },
    };
  }
  const username = normalizeGithubUsername(rawUsername);
  if (!username) {
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'INVALID_USERNAME',
        message: 'GitHub usernames can only contain letters, numbers, and single hyphens (1–39 chars).',
      },
    };
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'ResumeCraft-AI',
    };
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      }),
      fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=15&type=owner`,
        {
          headers,
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
        }
      ),
    ]);

    if (userRes.status === 404) {
      return {
        status: 404,
        payload: {
          ok: false,
          code: 'NOT_FOUND',
          message: `No public GitHub account was found for "${username}".`,
        },
      };
    }
    if (!userRes.ok || !reposRes.ok) {
      return {
        status: 502,
        payload: {
          ok: false,
          code: 'UPSTREAM_ERROR',
          message: 'GitHub API is temporarily unavailable or rate-limited. Try again in a moment.',
        },
      };
    }

    const user = await readBoundedJson<GithubUserJson>(userRes);
    const reposRaw = await readBoundedJson<GithubRepoJson[]>(reposRes);
    const ownRepos = (Array.isArray(reposRaw) ? reposRaw : [])
      .filter((r) => !r.fork)
      .slice(0, 8);

    const claims: ImportedClaimPreview[] = [];
    const languages = new Set<string>();
    const rawLines: string[] = [
      `GitHub Public Profile: https://github.com/${username}`,
      user.name ? `Name: ${user.name}` : '',
      user.location ? `Location: ${user.location}` : '',
      user.bio ? `Bio: ${user.bio}` : '',
      '',
      'Public Repositories (non-fork):',
    ].filter((l) => l !== '');

    for (const repo of ownRepos) {
      const startYear = repo.created_at ? repo.created_at.slice(0, 4) : '';
      const endYear = repo.pushed_at ? repo.pushed_at.slice(0, 4) : '';
      const dateRange =
        startYear && endYear && startYear !== endYear
          ? `${startYear} – ${endYear}`
          : startYear || endYear;

      if (repo.language) languages.add(repo.language);
      const stackParts = [repo.language, ...(repo.topics || []).slice(0, 4)].filter(Boolean);
      const detailLines = [
        repo.description ? repo.description.trim() : `Public repository built with ${repo.language || 'code'}.`,
        repo.stargazers_count && repo.stargazers_count > 0
          ? `GitHub repository (${repo.stargazers_count} stars): ${repo.html_url || ''}`
          : repo.html_url
            ? `Repository URL: ${repo.html_url}`
            : '',
      ].filter(Boolean);

      claims.push({
        type: 'project',
        title: repo.name,
        subtitle: stackParts.join(' · '),
        dateRange,
        details: detailLines.join('\n'),
        sourceSnippet: `${repo.html_url || `github.com/${username}/${repo.name}`}${repo.description ? ` — ${repo.description}` : ''}`,
        confidence: repo.description ? 'high' : 'medium',
      });

      rawLines.push(
        `- ${repo.name} (${dateRange || 'date unknown'}) [${stackParts.join(', ') || 'No language tag'}]: ${
          repo.description || 'No description'
        }`
      );
    }

    if (languages.size > 0) {
      const langList = Array.from(languages).join(', ');
      claims.push({
        type: 'skill',
        title: 'Languages observed in public GitHub repos',
        subtitle: `github.com/${username}`,
        dateRange: '',
        details: langList,
        sourceSnippet: `Primary languages across ${ownRepos.length} public repositories: ${langList}`,
        confidence: 'medium',
      });
    }

    const questions: string[] = [];
    if (ownRepos.length === 0) {
      questions.push('No original (non-fork) public repositories were found on this GitHub profile.');
    } else if (ownRepos.some((r) => !r.description)) {
      questions.push(
        'Some repositories had no GitHub description—add your specific contribution and outcome before saving.'
      );
    }

    const rawText = rawLines.join('\n');
    return {
      status: 200,
      payload: {
        ok: true,
        result: {
          personal: {
            fullName: user.name || '',
            email: user.email || '',
            phone: '',
            location: user.location || '',
          },
          rawText,
          claims,
          questions,
          sourceMeta: {
            fileName: `GitHub_${username}.json`,
            mimeType: 'application/json',
            textHash: sha256(rawText),
          },
        },
      },
    };
  } catch {
    return {
      status: 502,
      payload: {
        ok: false,
        code: 'FETCH_FAILED',
        message: 'Could not reach GitHub right now. Please check the username and try again.',
      },
    };
  }
}

interface OrcidDateObj {
  year?: { value?: string } | null;
  month?: { value?: string } | null;
}

interface OrcidAffiliationSummary {
  'role-title'?: string | null;
  'department-name'?: string | null;
  organization?: { name?: string | null } | null;
  'start-date'?: OrcidDateObj | null;
  'end-date'?: OrcidDateObj | null;
}

interface OrcidWorkSummary {
  title?: { title?: { value?: string | null } | null } | null;
  'journal-title'?: { value?: string | null } | null;
  type?: string | null;
  'publication-date'?: OrcidDateObj | null;
  url?: { value?: string | null } | null;
}

interface OrcidRecordJson {
  person?: {
    name?: {
      'given-names'?: { value?: string | null } | null;
      'family-name'?: { value?: string | null } | null;
    } | null;
    emails?: { email?: Array<{ email?: string | null }> } | null;
  } | null;
  'activities-summary'?: {
    employments?: {
      'affiliation-group'?: Array<{
        summaries?: Array<{ 'employment-summary'?: OrcidAffiliationSummary }>;
      }>;
    };
    educations?: {
      'affiliation-group'?: Array<{
        summaries?: Array<{ 'education-summary'?: OrcidAffiliationSummary }>;
      }>;
    };
    works?: {
      group?: Array<{
        'work-summary'?: OrcidWorkSummary[];
      }>;
    };
  } | null;
}

function buildOrcidRange(start?: OrcidDateObj | null, end?: OrcidDateObj | null): string {
  const s = formatYearMonth(start?.year?.value, start?.month?.value);
  const e = formatYearMonth(end?.year?.value, end?.month?.value);
  if (s && e) return `${s} – ${e}`;
  if (s) return `${s} – Present`;
  return e;
}

export async function fetchOrcidClaims(rawOrcid: unknown): Promise<ImporterOutcome> {
  if (typeof rawOrcid !== 'string') {
    return {
      status: 400,
      payload: { ok: false, code: 'INVALID_ORCID', message: 'Provide a valid ORCID iD.' },
    };
  }
  const orcidId = normalizeOrcidId(rawOrcid);
  if (!orcidId) {
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'INVALID_ORCID',
        message: 'ORCID iD must match 0000-0000-0000-0000 (last character may be X).',
      },
    };
  }

  try {
    const res = await fetch(`https://pub.orcid.org/v3.0/${encodeURIComponent(orcidId)}/record`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ResumeCraft-AI',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });

    if (res.status === 404) {
      return {
        status: 404,
        payload: {
          ok: false,
          code: 'NOT_FOUND',
          message: `No public ORCID record was found for "${orcidId}".`,
        },
      };
    }
    if (!res.ok) {
      return {
        status: 502,
        payload: {
          ok: false,
          code: 'UPSTREAM_ERROR',
          message: 'ORCID public registry could not be reached right now.',
        },
      };
    }

    const data = await readBoundedJson<OrcidRecordJson>(res, 1024 * 1024);
    const given = data.person?.name?.['given-names']?.value || '';
    const family = data.person?.name?.['family-name']?.value || '';
    const fullName = `${given} ${family}`.trim();
    const email = data.person?.emails?.email?.[0]?.email || '';

    const claims: ImportedClaimPreview[] = [];
    const rawLines: string[] = [
      `ORCID Public Record: https://orcid.org/${orcidId}`,
      fullName ? `Researcher: ${fullName}` : '',
    ].filter(Boolean);

    const empGroups = data['activities-summary']?.employments?.['affiliation-group'] || [];
    for (const grp of empGroups.slice(0, 6)) {
      const emp = grp.summaries?.[0]?.['employment-summary'];
      if (!emp) continue;
      const title = emp['role-title'] || emp['department-name'] || 'Research / Academic Role';
      const org = emp.organization?.name || '';
      const dateRange = buildOrcidRange(emp['start-date'], emp['end-date']);
      claims.push({
        type: 'role',
        title,
        subtitle: org,
        dateRange,
        details: emp['department-name'] ? `Department: ${emp['department-name']}` : '',
        sourceSnippet: `ORCID Employment: ${title}${org ? ` at ${org}` : ''} (${dateRange || 'dates unlisted'})`,
        confidence: org ? 'high' : 'medium',
      });
      rawLines.push(`Employment: ${title} — ${org} (${dateRange})`);
    }

    const eduGroups = data['activities-summary']?.educations?.['affiliation-group'] || [];
    for (const grp of eduGroups.slice(0, 5)) {
      const edu = grp.summaries?.[0]?.['education-summary'];
      if (!edu) continue;
      const degree = edu['role-title'] || edu['department-name'] || 'Academic Degree';
      const school = edu.organization?.name || '';
      const dateRange = buildOrcidRange(edu['start-date'], edu['end-date']);
      claims.push({
        type: 'education',
        title: degree,
        subtitle: school,
        dateRange,
        details: edu['department-name'] && edu['department-name'] !== degree ? edu['department-name'] : '',
        sourceSnippet: `ORCID Education: ${degree}${school ? ` at ${school}` : ''} (${dateRange || 'dates unlisted'})`,
        confidence: school ? 'high' : 'medium',
      });
      rawLines.push(`Education: ${degree} — ${school} (${dateRange})`);
    }

    const workGroups = data['activities-summary']?.works?.group || [];
    for (const grp of workGroups.slice(0, 12)) {
      const work = grp['work-summary']?.[0];
      const title = work?.title?.title?.value?.trim();
      if (!work || !title) continue;
      const journal = work['journal-title']?.value || work.type || '';
      const dateRange = formatYearMonth(
        work['publication-date']?.year?.value,
        work['publication-date']?.month?.value
      );
      const rawUrl = work.url?.value?.trim() || '';
      const url = rawUrl && isSafeExternalUrl(rawUrl) ? rawUrl : '';
      claims.push({
        type: 'publication',
        title,
        subtitle: journal,
        dateRange,
        details: url ? `Source link: ${url}` : '',
        sourceSnippet: `ORCID Work: ${title}${journal ? ` (${journal})` : ''}${dateRange ? `, ${dateRange}` : ''}`,
        confidence: 'high',
      });
      rawLines.push(`Publication: ${title} — ${journal} (${dateRange})`);
    }

    const questions: string[] = [];
    if (claims.length === 0) {
      questions.push(
        'This ORCID profile has no publicly visible employment, education, or publication entries. Check visibility settings in ORCID.'
      );
    } else {
      questions.push(
        'Review imported roles and publications below and add concrete bullet points or responsibilities where helpful.'
      );
    }

    const rawText = rawLines.join('\n');
    return {
      status: 200,
      payload: {
        ok: true,
        result: {
          personal: {
            fullName,
            email,
            phone: '',
            location: '',
          },
          rawText,
          claims,
          questions,
          sourceMeta: {
            fileName: `ORCID_${orcidId}.json`,
            mimeType: 'application/json',
            textHash: sha256(rawText),
          },
        },
      },
    };
  } catch {
    return {
      status: 502,
      payload: {
        ok: false,
        code: 'FETCH_FAILED',
        message: 'Could not reach the ORCID public API right now. Please try again.',
      },
    };
  }
}
