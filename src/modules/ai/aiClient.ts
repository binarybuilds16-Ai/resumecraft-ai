import { auth } from '../../services/firebase';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUiStore } from '../../stores/useUiStore';

export type ClientAiAction =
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

export interface AiActionResponse<T = unknown> {
  ok: boolean;
  cached?: boolean;
  provider?: string;
  creditUsed?: boolean;
  result?: T;
  guardrailWarning?: string;
  usage?: { used: number; limit: number; plan?: 'free' | 'pro'; creditsBalance?: number };
  code?: string;
  message?: string;
}

const activeControllers = new Map<string, AbortController>();

export function cancelAiAction(cancelKey: string): void {
  const ctrl = activeControllers.get(cancelKey);
  if (ctrl) {
    ctrl.abort();
    activeControllers.delete(cancelKey);
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // ignore
    }
  }
  return headers;
}

export async function invokeAiAction<T>(params: {
  action: ClientAiAction;
  text: string;
  imageData?: {
    base64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  };
  context?: {
    role?: string;
    org?: string;
    jobDescription?: string;
    missingKeywords?: string[];
    goal?: string;
    pageLimit?: 1 | 2 | 'auto';
    docType?:
      | 'cover_letter'
      | 'linkedin_profile'
      | 'follow_up_email'
      | 'referral_request'
      | 'cold_outreach';
    company?: string;
    persona?: 'hr' | 'technical' | 'domain';
    round?: 'behavioral' | 'technical' | 'domain';
    currentOfferSummary?: string;
    targetComp?: string;
    competingOffer?: string;
    location?: string;
  };
  cancelKey?: string;
}): Promise<AiActionResponse<T>> {
  const cancelKey = params.cancelKey || params.action;
  const prev = activeControllers.get(cancelKey);
  if (prev) prev.abort();

  const controller = new AbortController();
  activeControllers.set(cancelKey, controller);

  const guestId = useAuthStore.getState().guestId;
  const headers = await getAuthHeaders();

  try {
    const res = await fetch('/api/v1/ai', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        action: params.action,
        text: params.text,
        imageData: params.imageData,
        context: params.context,
        guestId,
      }),
    });

    const data = (await res.json()) as AiActionResponse<T>;
    if (data.usage) {
      useUiStore.getState().setAiQuota(data.usage);
    }
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, code: 'ABORTED', message: 'Request cancelled.' };
    }
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the AI gateway. Please check your connection and try again.',
    };
  } finally {
    if (activeControllers.get(cancelKey) === controller) {
      activeControllers.delete(cancelKey);
    }
  }
}

export async function fetchAiQuota(): Promise<{ used: number; limit: number } | null> {
  const guestId = useAuthStore.getState().guestId;
  const headers = await getAuthHeaders();
  try {
    const res = await fetch(`/api/v1/ai/quota?guestId=${encodeURIComponent(guestId)}`, {
      method: 'GET',
      headers,
    });
    const data = (await res.json()) as { ok: boolean; usage?: { used: number; limit: number } };
    if (data.ok && data.usage) {
      useUiStore.getState().setAiQuota(data.usage);
      return data.usage;
    }
  } catch {
    // ignore
  }
  return null;
}
