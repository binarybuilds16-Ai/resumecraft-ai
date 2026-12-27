import {
  Claim,
  JobApplication,
  JobMatchRecord,
  PortfolioConfig,
  Resume,
  ResumeVersion,
  SourceDocument,
  UserProfile,
} from '../types/resume';
import { destroyLocalVault, readEncryptedLocalJson, writeEncryptedLocalJson } from './localVault';

export const GUEST_STORAGE_KEY = 'resumecraft_guest_workspace_v1';

export interface GuestWorkspace {
  profile: UserProfile;
  resumes: Resume[];
  versions: Record<string, ResumeVersion[]>;
  claims: Claim[];
  sources: SourceDocument[];
  jobs: JobMatchRecord[];
  applications?: JobApplication[];
  portfolios?: PortfolioConfig[];
}

export interface StorageContext {
  uid: string;
  isGuest: boolean;
}

export async function getGuestWorkspace(guestId: string): Promise<GuestWorkspace> {
  const parsed = await readEncryptedLocalJson<GuestWorkspace>(GUEST_STORAGE_KEY);
  if (parsed) {
    return {
      ...parsed,
      applications: parsed.applications || [],
      portfolios: parsed.portfolios || [],
    };
  }
  const now = Date.now();
  const initial: GuestWorkspace = {
    profile: {
      uid: guestId,
      displayName: 'Guest User',
      email: '',
      theme: (localStorage.getItem('resumecraft_theme') as UserProfile['theme']) || 'system',
      goal: 'fresher',
      aiConsent: false,
      aiUsageDate: new Date().toISOString().slice(0, 10),
      aiUsageCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    resumes: [],
    versions: {},
    claims: [],
    sources: [],
    jobs: [],
    applications: [],
    portfolios: [],
  };
  await saveGuestWorkspace(initial);
  return initial;
}

export async function saveGuestWorkspace(ws: GuestWorkspace): Promise<void> {
  try {
    await writeEncryptedLocalJson(GUEST_STORAGE_KEY, ws);
  } catch {
    // Ignore storage quota issues silently
  }
}

export async function clearGuestWorkspace(): Promise<void> {
  await destroyLocalVault(GUEST_STORAGE_KEY);
}

// Removes undefined values recursively before writing to Firestore
export function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    // Firestore transforms such as serverTimestamp() must reach the SDK intact.
    const prototype = Object.getPrototypeOf(obj);
    if (prototype !== Object.prototype && prototype !== null) return obj;
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefined(v);
      }
    }
    return clean as T;
  }
  return obj;
}
