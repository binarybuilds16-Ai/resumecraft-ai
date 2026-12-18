import { z } from 'zod';

export type AiActionType =
  | 'improveBullet'
  | 'shortenBullet'
  | 'fixGrammar'
  | 'writeSummary'
  | 'extractClaims'
  | 'matchJob'
  | 'tailorResumeBullets'
  | 'careerInterview'
  | 'generateCareerDoc'
  | 'negotiateOffer'
  | 'recruiterSimulation'
  | 'careerRoadmap'
  | 'mockInterview'
  | 'buildResumeDraft'
  | 'ocrDocumentImage';

export const LIGHTWEIGHT_ACTIONS = new Set<AiActionType>(['fixGrammar', 'shortenBullet']);

export const aiRequestSchema = z.object({
  action: z.enum([
    'improveBullet',
    'shortenBullet',
    'fixGrammar',
    'writeSummary',
    'extractClaims',
    'matchJob',
    'tailorResumeBullets',
    'careerInterview',
    'generateCareerDoc',
    'negotiateOffer',
    'recruiterSimulation',
    'careerRoadmap',
    'mockInterview',
    'buildResumeDraft',
    'ocrDocumentImage',
  ]),
  text: z.string().min(1).max(32000),
  imageData: z
    .object({
      base64: z.string().min(16).max(5_000_000),
      mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    })
    .optional(),
  context: z
    .object({
      role: z.string().max(140).optional(),
      org: z.string().max(140).optional(),
      jobDescription: z.string().max(15000).optional(),
      missingKeywords: z.array(z.string().max(80)).max(50).optional(),
      goal: z.string().max(60).optional(),
      pageLimit: z.union([z.literal(1), z.literal(2), z.literal('auto')]).optional(),
      docType: z
        .enum([
          'cover_letter',
          'linkedin_profile',
          'follow_up_email',
          'referral_request',
          'cold_outreach',
        ])
        .optional(),
      company: z.string().max(140).optional(),
      persona: z.enum(['hr', 'technical', 'domain']).optional(),
      round: z.enum(['behavioral', 'technical', 'domain']).optional(),
      currentOfferSummary: z.string().max(800).optional(),
      targetComp: z.string().max(240).optional(),
      competingOffer: z.string().max(600).optional(),
      location: z.string().max(140).optional(),
    })
    .optional(),
  guestId: z.string().max(128).optional(),
  useCreditIfQuotaExceeded: z.boolean().optional(),
  idempotencyKey: z.string().max(120).optional(),
});

export type AiRequestPayload = z.infer<typeof aiRequestSchema>;

export const bulletResponseSchema = z.object({
  text: z.string().min(1).max(1200),
  questions: z.array(z.string().max(240)).max(4).default([]),
});

export const extractedClaimSchema = z.object({
  type: z.enum([
    'role',
    'education',
    'project',
    'skill',
    'achievement',
    'certification',
    'publication',
    'language',
    'other',
  ]),
  title: z.string().min(1).max(180),
  subtitle: z.string().max(180).optional().default(''),
  dateRange: z.string().max(80).optional().default(''),
  details: z.string().max(2000).optional().default(''),
  sourceSnippet: z.string().max(1000).optional().default(''),
  confidence: z.enum(['high', 'medium', 'low']).default('medium'),
});

export const extractClaimsResponseSchema = z.object({
  personal: z
    .object({
      fullName: z.string().max(120).optional().default(''),
      email: z.string().max(254).optional().default(''),
      phone: z.string().max(40).optional().default(''),
      location: z.string().max(120).optional().default(''),
    })
    .optional()
    .default({ fullName: '', email: '', phone: '', location: '' }),
  claims: z.array(extractedClaimSchema).max(60).default([]),
  questions: z.array(z.string().max(240)).max(5).default([]),
});

export const matchJobResponseSchema = z.object({
  summarySuggestion: z.string().max(1200).default(''),
  relevantHighlights: z.array(z.string().max(300)).max(6).default([]),
  gapNotes: z.array(z.string().max(240)).max(6).default([]),
  questions: z.array(z.string().max(240)).max(4).default([]),
});

export const tailorResumeBulletsResponseSchema = z.object({
  rewrites: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        section: z.enum(['experience', 'internships', 'research', 'projects']),
        itemTitle: z.string().max(180).default(''),
        originalBullet: z.string().min(1).max(600),
        tailoredBullet: z.string().min(1).max(600),
        matchedKeywords: z.array(z.string().max(80)).max(12).default([]),
        rationale: z.string().max(240).default(''),
      })
    )
    .max(12)
    .default([]),
  skillHighlightTip: z.string().max(320).default(''),
  questions: z.array(z.string().max(240)).max(4).default([]),
});

export const careerInterviewResponseSchema = z.object({
  assistantMessage: z.string().min(1).max(900),
  missingInfoDetected: z.array(z.string().max(180)).max(4).default([]),
  draftClaims: z.array(extractedClaimSchema).max(6).default([]),
  suggestedSkills: z
    .array(
      z.object({
        skill: z.string().min(1).max(80),
        reason: z.string().max(220),
        confidence: z.enum(['high', 'medium', 'low']).default('medium'),
      })
    )
    .max(6)
    .default([]),
});

export const careerDocResponseSchema = z.object({
  title: z.string().min(1).max(160),
  content: z.string().min(1).max(6000),
  groundedFactsUsed: z.array(z.string().max(240)).max(8).default([]),
  questions: z.array(z.string().max(240)).max(4).default([]),
});

export const negotiateOfferResponseSchema = z.object({
  positionSummary: z.string().min(1).max(800),
  leveragePoints: z.array(z.string().max(320)).max(6).default([]),
  counterOfferEmail: z.string().min(1).max(4000),
  recruiterCallScript: z.string().min(1).max(3000),
  objections: z
    .array(
      z.object({
        objection: z.string().min(1).max(260),
        rebuttal: z.string().min(1).max(600),
      })
    )
    .max(5)
    .default([]),
  nonSalaryPerks: z.array(z.string().max(220)).max(6).default([]),
});

export const recruiterSimResponseSchema = z.object({
  personaLabel: z.string().min(1).max(120),
  firstImpression: z.string().min(1).max(900),
  strengths: z.array(z.string().max(280)).max(6).default([]),
  weaknesses: z.array(z.string().max(280)).max(6).default([]),
  interviewQuestions: z.array(z.string().max(260)).max(5).default([]),
  actionableNextSteps: z.array(z.string().max(260)).max(5).default([]),
});

export const careerRoadmapResponseSchema = z.object({
  targetRole: z.string().min(1).max(160),
  verifiedStrengths: z.array(z.string().max(260)).max(6).default([]),
  prioritizedGaps: z
    .array(
      z.object({
        skill: z.string().min(1).max(120),
        priority: z.enum(['core', 'recommended']).default('recommended'),
        why: z.string().max(280),
      })
    )
    .max(8)
    .default([]),
  roadmap306090: z
    .array(
      z.object({
        phase: z.string().min(1).max(60),
        focus: z.string().min(1).max(180),
        actions: z.array(z.string().max(240)).max(4).default([]),
        portfolioDeliverable: z.string().max(260),
      })
    )
    .max(3)
    .default([]),
  groundedDisclaimer: z
    .string()
    .max(320)
    .default(
      'Gaps listed above are for learning and portfolio building—never add unverified skills to your resume until earned.'
    ),
});

export const mockInterviewResponseSchema = z.object({
  feedback: z
    .object({
      clarityNote: z.string().max(320).default(''),
      starCheck: z.string().max(320).default(''),
      missingDetail: z.string().max(280).default(''),
      suggestedRefinement: z.string().max(520).default(''),
    })
    .optional(),
  nextQuestion: z.string().min(1).max(400),
  questionFocus: z.string().min(1).max(120),
  roundComplete: z.boolean().default(false),
});

export const VALID_TEMPLATE_IDS = [
  'minimal', 'nordic', 'ivory', 'clarity', 'slate',
  'concise', 'compact-pro', 'swift', 'crisp', 'pulse',
  'detailed', 'chronicle', 'dossier', 'narrative', 'folio',
  'fresher', 'catalyst', 'horizon', 'prism', 'kinetic', 'studio', 'aurora',
  'executive', 'apex', 'summit', 'vanguard', 'meridian', 'heritage',
  'software', 'vector', 'monolith', 'vertex', 'cobalt',
  'clinical', 'regulatory', 'academic', 'oxford',
  'portrait-minimal', 'portrait-concise', 'portrait-detailed', 'portrait-executive',
  'portrait-sidebar-left', 'portrait-sidebar-right', 'portrait-banner', 'portrait-editorial',
  'portrait-modern', 'portrait-tech', 'portrait-clinical', 'portrait-creative', 'portrait-academic',
] as const;

export const buildResumeDraftResponseSchema = z.object({
  title: z.string().min(1).max(140).default('My Resume'),
  detectedStage: z
    .enum(['fresher', 'early_career', 'experienced', 'academic', 'clinical'])
    .default('early_career'),
  recommendedTemplateId: z
    .string()
    .transform((v) =>
      (VALID_TEMPLATE_IDS as readonly string[]).includes(v) ? v : 'fresher'
    )
    .default('fresher'),
  recommendedPageLimit: z.union([z.literal(1), z.literal(2), z.literal('auto')]).default(1),
  personal: z.object({
    fullName: z.string().max(120).default(''),
    headline: z.string().max(140).default(''),
    email: z.string().max(254).default(''),
    phone: z.string().max(40).default(''),
    location: z.string().max(120).default(''),
    links: z
      .array(
        z.object({
          label: z.string().max(60).default(''),
          url: z.string().max(300).default(''),
        })
      )
      .max(6)
      .default([]),
  }),
  summary: z.string().max(1200).default(''),
  experience: z
    .array(
      z.object({
        role: z.string().max(120).default(''),
        org: z.string().max(140).default(''),
        location: z.string().max(100).default(''),
        start: z.string().max(30).default(''),
        end: z.string().max(30).default(''),
        current: z.boolean().default(false),
        bullets: z.array(z.string().max(550)).max(10).default([]),
      })
    )
    .max(15)
    .default([]),
  internships: z
    .array(
      z.object({
        role: z.string().max(120).default(''),
        org: z.string().max(140).default(''),
        location: z.string().max(100).default(''),
        start: z.string().max(30).default(''),
        end: z.string().max(30).default(''),
        current: z.boolean().default(false),
        bullets: z.array(z.string().max(550)).max(8).default([]),
      })
    )
    .max(10)
    .default([]),
  education: z
    .array(
      z.object({
        degree: z.string().max(140).default(''),
        school: z.string().max(140).default(''),
        start: z.string().max(30).default(''),
        end: z.string().max(30).default(''),
        grade: z.string().max(40).default(''),
        bullets: z.array(z.string().max(400)).max(6).default([]),
      })
    )
    .max(8)
    .default([]),
  projects: z
    .array(
      z.object({
        name: z.string().max(140).default(''),
        role: z.string().max(100).default(''),
        date: z.string().max(40).default(''),
        link: z.string().max(300).default(''),
        bullets: z.array(z.string().max(500)).max(8).default([]),
      })
    )
    .max(10)
    .default([]),
  skills: z
    .array(
      z.object({
        group: z.string().max(80).default('Skills'),
        items: z.array(z.string().max(60)).max(25).default([]),
      })
    )
    .max(10)
    .default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().max(160).default(''),
        issuer: z.string().max(120).default(''),
        date: z.string().max(40).default(''),
        credentialId: z.string().max(80).default(''),
      })
    )
    .max(15)
    .default([]),
  achievements: z
    .array(
      z.object({
        title: z.string().max(180).default(''),
        subtitle: z.string().max(160).default(''),
        date: z.string().max(40).default(''),
        details: z.string().max(500).default(''),
      })
    )
    .max(15)
    .default([]),
  publications: z
    .array(
      z.object({
        title: z.string().max(180).default(''),
        subtitle: z.string().max(160).default(''),
        date: z.string().max(40).default(''),
        details: z.string().max(500).default(''),
      })
    )
    .max(15)
    .default([]),
  languages: z
    .array(
      z.object({
        title: z.string().max(180).default(''),
        subtitle: z.string().max(160).default(''),
      })
    )
    .max(10)
    .default([]),
  missingInfo: z.array(z.string().max(240)).max(6).default([]),
});

export const ocrDocumentResponseSchema = z.object({
  text: z.string().max(30000).default(''),
  confidence: z.enum(['high', 'medium', 'low']).default('medium'),
  warnings: z.array(z.string().max(220)).max(4).default([]),
});
