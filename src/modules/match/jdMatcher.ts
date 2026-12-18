import { Resume } from '../../types/resume';
import { serializeResumePlainText } from '../health/healthEngine';

export interface KeywordMatchAnalysis {
  matchPercent: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  totalKeywords: number;
  formulaExplanation: string;
}

const DOMAIN_PHRASES = [
  'ich-gcp',
  'clinical trials',
  'informed consent',
  'medidata rave',
  'veeva vault',
  'pharmacovigilance',
  'regulatory affairs',
  'adverse event',
  'protocol deviation',
  'investigator site file',
  'etmf',
  'edc',
  'sae reporting',
  'irb',
  'iec',
  'fda',
  'cdsco',
  'react',
  'typescript',
  'javascript',
  'node.js',
  'postgresql',
  'python',
  'sql',
  'aws',
  'docker',
  'git',
  'tailwind css',
  'rest api',
  'graphql',
  'ci/cd',
  'vitest',
  'jest',
  'playwright',
  'machine learning',
  'data analysis',
  'excel',
  'power bi',
  'tableau',
  'agile',
  'scrum',
  'project management',
  'stakeholder management',
];

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'always', 'among', 'and', 'any',
  'are', 'around', 'because', 'been', 'before', 'being', 'between', 'both', 'build', 'building',
  'candidate', 'collaborate', 'company', 'create', 'current', 'daily', 'degree', 'deliver',
  'description', 'develop', 'diverse', 'duties', 'each', 'email', 'employee', 'equal', 'excellent',
  'experience', 'familiar', 'fast', 'field', 'following', 'for', 'from', 'full', 'good', 'great',
  'have', 'help', 'high', 'hiring', 'ideal', 'including', 'into', 'job', 'join', 'just', 'keep',
  'knowledge', 'level', 'looking', 'make', 'more', 'most', 'must', 'need', 'new', 'next', 'not',
  'offer', 'only', 'open', 'opportunity', 'other', 'our', 'over', 'part', 'people', 'position',
  'preferred', 'qualifications', 'quality', 'related', 'required', 'requirements', 'responsibilities',
  'role', 'same', 'seeking', 'should', 'skills', 'some', 'strong', 'such', 'support', 'team',
  'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'through', 'time',
  'under', 'understanding', 'using', 'very', 'want', 'well', 'what', 'when', 'where', 'which',
  'while', 'who', 'will', 'with', 'within', 'without', 'work', 'working', 'would', 'year', 'years',
  'your', 'you', 'ability', 'across', 'plus', 'preferred', 'minimum', 'bachelor', 'master',
]);

function extractJobKeywords(jdText: string): string[] {
  const lower = jdText.slice(0, 25_000).toLowerCase();
  const found = new Set<string>();

  // 1. Known high-signal domain phrases & technical terms
  for (const phrase of DOMAIN_PHRASES) {
    if (lower.includes(phrase)) {
      found.add(phrase);
    }
  }

  // 2. Frequent significant single tokens from the JD
  const foundArr = Array.from(found);
  const freq = new Map<string, number>();
  const tokens = lower.match(/[a-z][a-z0-9+#./-]{2,26}/g) || [];
  for (const raw of tokens) {
    const tok = raw.replace(/^[./-]+|[./-]+$/g, '');
    if (tok.length < 3 || STOP_WORDS.has(tok)) continue;
    // Skip if already covered as part of a captured phrase
    if (foundArr.some((p) => p.includes(tok))) continue;
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }

  const rankedSingles = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, Math.max(0, 24 - found.size))
    .map(([word]) => word);

  rankedSingles.forEach((w) => found.add(w));
  return Array.from(found).slice(0, 26);
}

export function analyzeJobMatch(resume: Resume, jobDescription: string): KeywordMatchAnalysis {
  const resumeLower = serializeResumePlainText(resume).slice(0, 40_000).toLowerCase();
  const keywords = extractJobKeywords(jobDescription);

  if (keywords.length === 0) {
    return {
      matchPercent: 0,
      matchedKeywords: [],
      missingKeywords: [],
      totalKeywords: 0,
      formulaExplanation: 'Paste a fuller job description (at least a few sentences) to extract key requirements.',
    };
  }

  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const kw of keywords) {
    if (resumeLower.includes(kw)) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const matchPercent = Math.round((matchedKeywords.length / keywords.length) * 100);
  const formulaExplanation = `Calculated transparently: ${matchedKeywords.length} matched out of ${keywords.length} distinct requirements extracted from this job description (${matchedKeywords.length} ÷ ${keywords.length} = ${matchPercent}%).`;

  return {
    matchPercent,
    matchedKeywords,
    missingKeywords,
    totalKeywords: keywords.length,
    formulaExplanation,
  };
}
