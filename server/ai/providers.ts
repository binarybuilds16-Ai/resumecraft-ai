import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { z } from 'zod';
import {
  type AiProviderConfig,
  type AiProviderId,
  platformStore,
} from '../platformStore.ts';
import { structuredLog } from '../security.ts';
import { buildActionPrompt, validateAndParseResult, verifyGroundedNumbers } from './prompts.ts';
import {
  type AiActionType,
  type AiRequestPayload,
  type buildResumeDraftResponseSchema,
  type bulletResponseSchema,
  type careerDocResponseSchema,
  LIGHTWEIGHT_ACTIONS,
  type matchJobResponseSchema,
  type negotiateOfferResponseSchema,
  type tailorResumeBulletsResponseSchema,
} from './schemas.ts';

export interface ProviderInvokeParams {
  model: string;
  isLightweight: boolean;
  timeoutMs: number;
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  imageData?: { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };
}

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'resumecraft-ai/2.0.0',
        },
      },
    });
  }
  return cachedGeminiClient;
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) return trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function invokeGemini(params: ProviderInvokeParams): Promise<string> {
  const ai = getGeminiClient();
  const contents = params.imageData
    ? {
        parts: [
          {
            inlineData: {
              mimeType: params.imageData.mimeType,
              data: params.imageData.base64,
            },
          },
          { text: params.prompt },
        ],
      }
    : params.prompt;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('PROVIDER_TIMEOUT')), params.timeoutMs);

  try {
    const response = await ai.models.generateContent({
      model: params.model,
      contents,
      config: {
        abortSignal: controller.signal,
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: params.schema,
        thinkingConfig: {
          thinkingLevel: params.isLightweight ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
        },
      },
    });
    return (response.text ?? '{}').trim();
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error('PROVIDER_TIMEOUT');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function invokeOpenAiCompatible(
  url: string,
  apiKey: string,
  extraHeaders: Record<string, string>,
  params: ProviderInvokeParams
): Promise<string> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    redirect: 'error',
    signal: AbortSignal.timeout(params.timeoutMs),
    body: JSON.stringify({
      model: params.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${params.systemInstruction}\nReturn ONLY valid JSON matching the exact fields described in the user request.`,
        },
        { role: 'user', content: params.prompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP_${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || '{}';
  return extractJsonObject(content);
}

async function invokeCloudflareAi(params: ProviderInvokeParams): Promise<string> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_AI_API_TOKEN?.trim();
  if (!accountId || !token) throw new Error('MISSING_API_KEY');

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${params.model}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(params.timeoutMs),
      body: JSON.stringify({
        messages: [
          {
            role: 'system',
            content: `${params.systemInstruction}\nReturn ONLY a strict JSON object with no markdown.`,
          },
          { role: 'user', content: params.prompt },
        ],
      }),
    }
  );
  if (!res.ok) throw new Error(`HTTP_${res.status}`);
  const data = (await res.json()) as { result?: { response?: string } };
  return extractJsonObject(data.result?.response || '{}');
}

function invokeSimulatedLoadTest(reqData: AiRequestPayload): string {
  const { action, text, context } = reqData;
  if (action === 'improveBullet' || action === 'shortenBullet' || action === 'fixGrammar' || action === 'writeSummary') {
    return JSON.stringify({
      text: text.trim().slice(0, 600),
      questions: ['Would you like to add a verified measurable outcome?'],
    });
  }
  if (action === 'matchJob') {
    return JSON.stringify({
      summarySuggestion: text.trim().slice(0, 300),
      relevantHighlights: ['Verified project alignment'],
      gapNotes: ['Check missing keywords manually'],
      questions: [],
    });
  }
  if (action === 'tailorResumeBullets') {
    let parsedBullets: Array<{ id?: string; section?: string; itemTitle?: string; text?: string }> = [];
    try {
      const candidate = JSON.parse(text);
      if (Array.isArray(candidate)) parsedBullets = candidate;
    } catch {
      parsedBullets = text
        .split('\n')
        .map((line, i) => ({
          id: `b_${i}`,
          section: 'experience',
          itemTitle: context?.role || 'Experience',
          text: line.trim(),
        }))
        .filter((b) => b.text.length > 0);
    }
    const validSections = new Set(['experience', 'internships', 'research', 'projects']);
    const rewrites = parsedBullets.slice(0, 6).map((b, idx) => {
      const sec = validSections.has(String(b.section)) ? String(b.section) : 'experience';
      const orig = String(b.text || '').trim() || 'Delivered core project milestone.';
      return {
        id: String(b.id || `b_${idx}`),
        section: sec,
        itemTitle: String(b.itemTitle || 'Role'),
        originalBullet: orig,
        tailoredBullet: orig,
        matchedKeywords: (context?.missingKeywords || []).slice(0, 2),
        rationale: 'Preserved verified scope and terminology aligned with target role.',
      };
    });
    return JSON.stringify({
      rewrites,
      skillHighlightTip: 'Highlight your verified tools matching the role at the top of your Skills section.',
      questions: ['Do you have verified metrics for any unquantified deliverables?'],
    });
  }
  if (action === 'generateCareerDoc') {
    const role = context?.role || 'Target Role';
    const company = context?.company || 'the hiring team';
    const docType = context?.docType || 'cover_letter';
    const titles: Record<string, string> = {
      cover_letter: `Cover Letter — ${role} at ${company}`,
      linkedin_profile: `LinkedIn Profile Headline & About — ${role}`,
      follow_up_email: `Follow-Up Note — ${role} (${company})`,
      referral_request: `Referral Request Message — ${role} at ${company}`,
      cold_outreach: `Hiring Manager Outreach — ${role} at ${company}`,
    };
    return JSON.stringify({
      title: titles[docType] || `Career Document — ${role}`,
      content: text.trim().slice(0, 650) || `Dear ${company},\n\nI am writing regarding the ${role} opening based on my verified project background.`,
      groundedFactsUsed: ['Verified experience and skills supplied in your active resume.'],
      questions: ['Would you like to highlight a specific project milestone for this company?'],
    });
  }
  if (action === 'negotiateOffer') {
    const role = context?.role || 'this role';
    const company = context?.company || 'the team';
    const offer = context?.currentOfferSummary || 'the initial compensation package';
    const target = context?.targetComp || 'a mutually aligned target package';
    return JSON.stringify({
      positionSummary: `Thank ${company} for the ${role} offer (${offer}), anchor on your verified execution record, and respectfully propose ${target}.`,
      leveragePoints: [
        'Verified technical and domain execution directly transferable to immediate team priorities.',
        'Smooth onboarding trajectory evidenced by prior cross-functional project delivery.',
      ],
      counterOfferEmail: `Subject: ${role} Offer — Thank You & Compensation Discussion\n\nHi Hiring Team,\n\nThank you for extending the offer for ${role} at ${company} (${offer}). I am genuinely excited about the team and scope of work.\n\nBased on my verified background and the responsibilities we discussed, I would love to explore whether we can move toward ${target}. Let me know a good time to connect for a quick call.\n\nBest regards`,
      recruiterCallScript: `Opening: "Thanks again for the offer for ${role} at ${company} — I'm very excited about the team."\nAsk: "Looking at the total package (${offer}) against the scope we aligned on, is there flexibility to move closer to ${target}?"\nClose: "Happy to walk through how my background maps directly to Q1 deliverables."`,
      objections: [
        {
          objection: 'This is the top of our current base salary band for this level.',
          rebuttal: 'I understand band constraints. If base is fixed, could we review a one-time signing bonus, accelerated 6-month review, or additional equity/learning stipend?',
        },
      ],
      nonSalaryPerks: [
        'One-time joining or relocation bonus',
        'Guaranteed 6-month performance & compensation review',
        'Annual conference / certification budget',
        'Hybrid or flexible work arrangement',
      ],
    });
  }
  return JSON.stringify({
    text: text.trim().slice(0, 400),
    questions: [],
  });
}

async function invokeSingleProvider(
  cfg: AiProviderConfig,
  reqData: AiRequestPayload,
  params: ProviderInvokeParams
): Promise<string> {
  if (process.env.AI_SIMULATE_LOAD_TEST === '1' && process.env.NODE_ENV !== 'production') {
    if (process.env.AI_SIMULATE_FAIL_PROVIDER === cfg.id) {
      throw new Error('SIMULATED_PROVIDER_OUTAGE');
    }
    await new Promise((r) => setTimeout(r, 8));
    return invokeSimulatedLoadTest(reqData);
  }

  if (cfg.id === 'gemini') {
    return invokeGemini(params);
  }
  if (cfg.id === 'groq') {
    const key = process.env.GROQ_API_KEY?.trim();
    if (!key) throw new Error('MISSING_API_KEY');
    return invokeOpenAiCompatible('https://api.groq.com/openai/v1/chat/completions', key, {}, params);
  }
  if (cfg.id === 'openrouter') {
    const key = process.env.OPENROUTER_API_KEY?.trim();
    if (!key) throw new Error('MISSING_API_KEY');
    return invokeOpenAiCompatible(
      'https://openrouter.ai/api/v1/chat/completions',
      key,
      {
        'HTTP-Referer': process.env.APP_URL || 'https://resumecraft.ai',
        'X-Title': 'ResumeCraft AI',
      },
      params
    );
  }
  return invokeCloudflareAi(params);
}

const CIRCUIT_OPEN_MS = 60_000;
const CIRCUIT_FAILURE_THRESHOLD = 3;

function isProviderHealthy(id: AiProviderId): boolean {
  const health = platformStore.providerHealth.get(id);
  if (!health) return true;
  if (health.circuitState === 'closed') return true;
  if (health.circuitState === 'open' && health.openedAt && Date.now() - health.openedAt >= CIRCUIT_OPEN_MS) {
    health.circuitState = 'half_open';
    return true;
  }
  return health.circuitState === 'half_open';
}

function recordProviderSuccess(id: AiProviderId, latencyMs: number, inChars: number, outChars: number): void {
  const health = platformStore.providerHealth.get(id);
  if (!health) return;
  health.circuitState = 'closed';
  health.consecutiveFailures = 0;
  health.openedAt = null;
  health.totalCalls += 1;
  health.lastLatencyMs = latencyMs;
  health.estimatedInputTokens += Math.ceil(inChars / 4);
  health.estimatedOutputTokens += Math.ceil(outChars / 4);
}

function recordProviderFailure(id: AiProviderId, errorMsg: string): void {
  const health = platformStore.providerHealth.get(id);
  if (!health) return;
  health.totalCalls += 1;
  health.totalFailures += 1;
  health.consecutiveFailures += 1;
  health.lastError = errorMsg.slice(0, 140);
  if (health.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
    health.circuitState = 'open';
    health.openedAt = Date.now();
  }
}

export async function executeWithFailover(
  reqData: AiRequestPayload
): Promise<{ result: unknown; providerUsed: AiProviderId; guardrailWarning?: string }> {
  const requiresVision = Boolean(reqData.imageData);
  const isLightweight = LIGHTWEIGHT_ACTIONS.has(reqData.action);

  const candidates = [...platformStore.config.providers]
    .filter((p) => p.enabled && platformStore.isProviderConfigured(p.id))
    .filter((p) => (!requiresVision ? true : p.supportsVision))
    .sort((a, b) => a.priority - b.priority);

  if (candidates.length === 0) {
    throw new Error('NO_PROVIDER_CONFIGURED');
  }

  let lastError: unknown = new Error('ALL_PROVIDERS_FAILED');
  let usedFallback = false;

  for (let idx = 0; idx < candidates.length; idx++) {
    const cfg = candidates[idx];
    if (!isProviderHealthy(cfg.id)) {
      continue;
    }
    if (idx > 0) usedFallback = true;

    const model = isLightweight ? cfg.lightModel : cfg.primaryModel;
    const started = Date.now();

    try {
      let finalResult: unknown = null;
      let guardrailWarning: string | undefined;

      for (let attempt = 0; attempt < 2; attempt++) {
        const promptBundle = buildActionPrompt(reqData, attempt === 1);
        const raw = await invokeSingleProvider(cfg, reqData, {
          model,
          isLightweight,
          timeoutMs: cfg.timeoutMs,
          systemInstruction: promptBundle.systemInstruction,
          prompt: promptBundle.prompt,
          schema: promptBundle.schema,
          imageData: reqData.imageData,
        });

        let validated: unknown;
        try {
          validated = validateAndParseResult(reqData.action, raw);
        } catch {
          if (attempt === 0) continue;
          throw new Error('SCHEMA_VALIDATION_FAILED');
        }

        if (
          reqData.action === 'improveBullet' ||
          reqData.action === 'shortenBullet' ||
          reqData.action === 'fixGrammar' ||
          reqData.action === 'writeSummary'
        ) {
          const resObj = validated as z.infer<typeof bulletResponseSchema>;
          const check = verifyGroundedNumbers(reqData.text, resObj.text);
          if (!check.valid) {
            if (attempt === 0) continue;
            guardrailWarning =
              'Our fact-check guardrail blocked unsupported numbers in the AI draft and kept your original wording.';
            finalResult = {
              text: reqData.text,
              questions: [
                ...resObj.questions,
                'Would you like to add a verified metric (like a count, duration, or percentage) to this line?',
              ].slice(0, 3),
            };
            break;
          }
        } else if (reqData.action === 'matchJob') {
          const resObj = validated as z.infer<typeof matchJobResponseSchema>;
          const check = verifyGroundedNumbers(reqData.text, resObj.summarySuggestion);
          if (!check.valid) {
            if (attempt === 0) continue;
            guardrailWarning = `Fact-check notice: verify these numbers not found in your input (${check.unsupported.slice(0, 5).join(', ')}).`;
          }
        } else if (reqData.action === 'tailorResumeBullets') {
          const resObj = validated as z.infer<typeof tailorResumeBulletsResponseSchema>;
          const combinedTailored = resObj.rewrites.map((r) => r.tailoredBullet).join('\n');
          const check = verifyGroundedNumbers(reqData.text, combinedTailored);
          if (!check.valid) {
            if (attempt === 0) continue;
            guardrailWarning =
              'Fact-check guardrail reverted any bullet where unsupported numbers appeared.';
            finalResult = {
              ...resObj,
              rewrites: resObj.rewrites.map((rw) =>
                verifyGroundedNumbers(rw.originalBullet, rw.tailoredBullet).valid
                  ? rw
                  : { ...rw, tailoredBullet: rw.originalBullet }
              ),
            };
            break;
          }
        } else if (reqData.action === 'generateCareerDoc') {
          const resObj = validated as z.infer<typeof careerDocResponseSchema>;
          const combinedSource = `${reqData.text}\n${reqData.context?.jobDescription || ''}`;
          const check = verifyGroundedNumbers(combinedSource, resObj.content);
          if (!check.valid) {
            if (attempt === 0) continue;
            guardrailWarning = `Fact-check notice: verify these numbers not found in your resume or JD (${check.unsupported.slice(0, 5).join(', ')}).`;
          }
        } else if (reqData.action === 'negotiateOffer') {
          const resObj = validated as z.infer<typeof negotiateOfferResponseSchema>;
          const combinedSource = [
            reqData.text,
            reqData.context?.currentOfferSummary || '',
            reqData.context?.targetComp || '',
            reqData.context?.competingOffer || '',
          ].join('\n');
          const combinedGenerated = `${resObj.counterOfferEmail}\n${resObj.recruiterCallScript}`;
          const check = verifyGroundedNumbers(combinedSource, combinedGenerated);
          if (!check.valid) {
            if (attempt === 0) continue;
            guardrailWarning = `Fact-check notice: verify these numbers not found in your offer details (${check.unsupported.slice(0, 5).join(', ')}).`;
          }
        } else if (reqData.action === 'buildResumeDraft') {
          const resObj = validated as z.infer<typeof buildResumeDraftResponseSchema>;
          const combinedGenerated = [
            resObj.summary,
            ...resObj.experience.flatMap((e) => e.bullets),
            ...resObj.internships.flatMap((i) => i.bullets),
            ...resObj.projects.flatMap((p) => p.bullets),
          ].join('\n');
          const check = verifyGroundedNumbers(reqData.text, combinedGenerated);
          if (!check.valid) {
            if (attempt === 0) continue;
            guardrailWarning = `Fact-check notice: verify these numbers not found in your input (${check.unsupported.slice(0, 5).join(', ')}).`;
          }
        }

        finalResult = validated;
        break;
      }

      if (!finalResult) throw new Error('AI_EMPTY_RESULT');

      const elapsed = Date.now() - started;
      recordProviderSuccess(
        cfg.id,
        elapsed,
        reqData.text.length,
        JSON.stringify(finalResult).length
      );
      if (usedFallback) {
        platformStore.telemetry.aiFallbacksTriggered += 1;
      }
      return { result: finalResult, providerUsed: cfg.id, guardrailWarning };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'PROVIDER_ERROR';
      recordProviderFailure(cfg.id, errMsg);
      platformStore.recordError('ai_gateway', `${cfg.id.toUpperCase()}_${errMsg}`, `Provider ${cfg.id} failed; checking fallback.`);
      structuredLog('warn', 'ai_provider_failed', { provider: cfg.id, error: errMsg });
      lastError = err;
    }
  }

  throw lastError;
}
