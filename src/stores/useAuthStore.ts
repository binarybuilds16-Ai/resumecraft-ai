import { clearAdminSessionToken } from '../services/platformClient';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { create } from 'zustand';
import {
  deleteAllUserData,
  ensureUserProfile,
  migrateGuestWorkspaceToCloud,
  StorageContext,
  updateUserProfile,
} from '../services/dataService';
import { auth, googleProvider, testFirestoreConnection } from '../services/firebase';
import { UserProfile } from '../types/resume';
import { applyThemeToDocument, useUiStore } from './useUiStore';

const GUEST_MODE_FLAG = 'resumecraft_guest_mode';
const GUEST_ID_KEY = 'resumecraft_guest_id';

export const COMPOSER_SESSION_KEY = 'resumecraft_create_draft_v1';

function clearSessionData() {
  clearAdminSessionToken();
  try {
    sessionStorage.removeItem(COMPOSER_SESSION_KEY);
    sessionStorage.removeItem('rc_adult_v1');
  } catch { /* Browser storage is unavailable. */ }
  try {
    localStorage.removeItem('resumecraft_offer_calc_v1');
  } catch { /* Browser storage is unavailable. */ }
}

let migrationInFlightUid: string | null = null;

async function syncPendingGuestDrafts(uid: string): Promise<void> {
  if (migrationInFlightUid === uid) return;
  migrationInFlightUid = uid;
  try {
    const count = await migrateGuestWorkspaceToCloud(uid);
    if (count > 0) {
      useUiStore.getState().addToast({
        title: count === 1 ? 'Guest draft synced to cloud' : `${count} guest drafts synced to cloud`,
        description: 'Your resume work is now safely stored in your account.',
        variant: 'success',
      });
    }
  } catch {
    useUiStore.getState().addToast({
      title: 'Guest sync did not finish',
      description: 'Local drafts were retained. Check your connection and browser storage before retrying.',
      variant: 'warning',
    });
  } finally {
    if (migrationInFlightUid === uid) {
      migrationInFlightUid = null;
    }
  }
}

function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{6,32}$/.test(existing)) return existing;
    let rand = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      rand = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
    } else {
      rand = Math.random().toString(36).slice(2, 14);
    }
    const created = `guest_${rand}`;
    localStorage.setItem(GUEST_ID_KEY, created);
    return created;
  } catch {
    return 'guest_local';
  }
}

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  plan: 'free' | 'pro';
  isGuest: boolean;
  guestId: string;
  authReady: boolean;
  emailUnverified: boolean;
  initAuth: () => () => void;
  setPlan: (plan: 'free' | 'pro') => void;
  refreshPlan: () => Promise<'free' | 'pro'>;
  getStorageContext: () => StorageContext | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<{ needsVerification: boolean }>;
  resendVerificationEmail: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  enterGuestMode: () => Promise<void>;
  logout: () => Promise<void>;
  updateAccountProfile: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'theme' | 'goal' | 'aiConsent' | 'lastResumeId'>>
  ) => Promise<void>;
  deleteAccountAndData: () => Promise<void>;
}

async function fetchPlanForSignedInUser(user: User): Promise<'free' | 'pro'> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/v1/wallet', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 'free';
    const data = (await res.json()) as { ok?: boolean; plan?: 'free' | 'pro' };
    return data.plan === 'pro' ? 'pro' : 'free';
  } catch {
    return 'free';
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  plan: 'free',
  isGuest: false,
  guestId: getOrCreateGuestId(),
  authReady: false,
  emailUnverified: false,

  setPlan: (plan) => set({ plan }),

  refreshPlan: async () => {
    const current = get().user;
    if (!current || get().isGuest || !current.emailVerified) {
      set({ plan: 'free' });
      return 'free';
    }
    const nextPlan = await fetchPlanForSignedInUser(current);
    set({ plan: nextPlan });
    return nextPlan;
  },

  initAuth: () => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        void testFirestoreConnection();
        try {
          localStorage.removeItem(GUEST_MODE_FLAG);
        } catch {
          // ignore
        }
        const isVerified = Boolean(firebaseUser.emailVerified);
        if (!isVerified) {
          set({
            user: firebaseUser,
            profile: null,
            isGuest: false,
            emailUnverified: true,
            authReady: true,
          });
          return;
        }
        try {
          const profile = await ensureUserProfile(
            { uid: firebaseUser.uid, isGuest: false },
            {
              displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
              email: firebaseUser.email || '',
            }
          );
          await syncPendingGuestDrafts(firebaseUser.uid);
          applyThemeToDocument(profile.theme);
          useUiStore.setState({ theme: profile.theme });
          set({
            user: firebaseUser,
            profile,
            plan: 'free',
            isGuest: false,
            emailUnverified: false,
            authReady: true,
          });
          void fetchPlanForSignedInUser(firebaseUser).then((resolvedPlan) => {
            if (auth.currentUser?.uid === firebaseUser.uid) {
              set({ plan: resolvedPlan });
            }
          });
        } catch {
          set({
            user: firebaseUser,
            profile: null,
            plan: 'free',
            isGuest: false,
            emailUnverified: false,
            authReady: true,
          });
        }
      } else {
        let guestActive = false;
        try { guestActive = localStorage.getItem(GUEST_MODE_FLAG) === '1'; } catch { /* Storage blocked. */ }
        if (guestActive) {
          const gid = getOrCreateGuestId();
          const profile = await ensureUserProfile(
            { uid: gid, isGuest: true },
            { displayName: 'Guest User', email: '' }
          ).catch(() => null);
          if (!profile) {
            set({ user: null, profile: null, isGuest: false, authReady: true, plan: 'free' });
            useUiStore.getState().addToast({ title: 'Guest data could not be opened', variant: 'error' });
            return;
          }
          set({
            user: null,
            profile,
            plan: 'free',
            isGuest: true,
            guestId: gid,
            emailUnverified: false,
            authReady: true,
          });
        } else {
          set({
            user: null,
            profile: null,
            plan: 'free',
            isGuest: false,
            emailUnverified: false,
            authReady: true,
          });
        }
      }
    });
    return unsub;
  },

  getStorageContext: () => {
    const { user, isGuest, guestId, emailUnverified } = get();
    if (user && !emailUnverified) {
      return { uid: user.uid, isGuest: false };
    }
    if (isGuest) {
      return { uid: guestId, isGuest: true };
    }
    return null;
  },

  signInWithGoogle: async () => {
    const res = await signInWithPopup(auth, googleProvider);
    useUiStore.getState().trackEvent('signup', { method: 'google' });
    if (res.user) {
      if (!res.user.emailVerified) {
        set({ user: res.user, profile: null, plan: 'free', isGuest: false, emailUnverified: true });
        return;
      }
      const profile = await ensureUserProfile(
        { uid: res.user.uid, isGuest: false },
        { displayName: res.user.displayName || 'Member', email: res.user.email || '' }
      );
      set({ user: res.user, profile, plan: 'free', isGuest: false, emailUnverified: false });
      void syncPendingGuestDrafts(res.user.uid);
      void fetchPlanForSignedInUser(res.user).then((resolvedPlan) => {
        if (auth.currentUser?.uid === res.user.uid) {
          set({ plan: resolvedPlan });
        }
      });
    }
  },

  signInWithEmail: async (email, password) => {
    const res = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (!res.user.emailVerified) {
      set({ user: res.user, plan: 'free', emailUnverified: true, isGuest: false });
      return;
    }
    const profile = await ensureUserProfile(
      { uid: res.user.uid, isGuest: false },
      { displayName: res.user.displayName || email.split('@')[0], email: res.user.email || email }
    );
    set({ user: res.user, profile, plan: 'free', isGuest: false, emailUnverified: false });
    void syncPendingGuestDrafts(res.user.uid);
    void fetchPlanForSignedInUser(res.user).then((resolvedPlan) => {
      if (auth.currentUser?.uid === res.user.uid) {
        set({ plan: resolvedPlan });
      }
    });
  },

  signUpWithEmail: async (name, email, password) => {
    const res = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(res.user, { displayName: name.trim() });
    await sendEmailVerification(res.user);
    useUiStore.getState().trackEvent('signup', { method: 'email' });
    set({ user: res.user, plan: 'free', emailUnverified: !res.user.emailVerified, isGuest: false });
    return { needsVerification: !res.user.emailVerified };
  },

  resendVerificationEmail: async () => {
    const current = auth.currentUser;
    if (current && !current.emailVerified) {
      await sendEmailVerification(current);
    }
  },

  requestPasswordReset: async (email) => {
    await sendPasswordResetEmail(auth, email.trim());
  },

  enterGuestMode: async () => {
    const gid = getOrCreateGuestId();
    const profile = await ensureUserProfile(
      { uid: gid, isGuest: true },
      { displayName: 'Guest User', email: '' }
    );
    try {
      localStorage.setItem(GUEST_MODE_FLAG, '1');
    } catch {
      // ignore
    }
    set({
      user: null,
      profile,
      plan: 'free',
      isGuest: true,
      guestId: gid,
      emailUnverified: false,
      authReady: true,
    });
  },

  logout: async () => {
    clearSessionData();
    const { isGuest } = get();
    if (isGuest) {
      try {
        localStorage.removeItem(GUEST_MODE_FLAG);
      } catch {
        // ignore
      }
      set({ user: null, profile: null, plan: 'free', isGuest: false, emailUnverified: false });
      return;
    }
    await signOut(auth);
    set({ user: null, profile: null, plan: 'free', isGuest: false, emailUnverified: false });
  },

  updateAccountProfile: async (patch) => {
    const ctx = get().getStorageContext();
    if (!ctx) return;
    await updateUserProfile(ctx, patch);
    set((s) => ({
      profile: s.profile ? { ...s.profile, ...patch, updatedAt: Date.now() } : null,
    }));
    if (patch.theme) {
      useUiStore.getState().setTheme(patch.theme);
    }
  },

  deleteAccountAndData: async () => {
    const ctx = get().getStorageContext();
    if (!ctx) throw new Error('SIGN_IN_REQUIRED');
    const current = auth.currentUser;
    if (!ctx.isGuest) {
      if (!current || current.uid !== ctx.uid) throw new Error('SIGN_IN_REQUIRED');
      // Check the original sign-in time before issuing any destructive writes.
      const signedInAt = Date.parse((await current.getIdTokenResult()).authTime);
      if (!Number.isFinite(signedInAt) || Date.now() - signedInAt > 4 * 60_000) {
        throw new Error('SIGN_IN_REQUIRED');
      }
    }
    await deleteAllUserData(ctx);
    clearSessionData();
    if (ctx.isGuest) {
      try {
        localStorage.removeItem(GUEST_MODE_FLAG);
        localStorage.removeItem(GUEST_ID_KEY);
      } catch { /* Browser storage is unavailable. */ }
    } else if (current) {
      await deleteUser(current);
    }
    set({ user: null, profile: null, plan: 'free', isGuest: false, emailUnverified: false });
  },
}));
