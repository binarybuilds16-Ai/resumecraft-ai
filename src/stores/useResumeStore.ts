import { create } from 'zustand';
import {
  createResumeDoc,
  createResumeVersion,
  deleteResumeDoc,
  deleteResumeVersion,
  getResumeById,
  listResumes,
  listResumeVersions,
  StorageContext,
  updateResumeDoc,
  updateUserProfile,
} from '../services/dataService';
import { createId, Resume, ResumeVersion } from '../types/resume';
import { useAuthStore } from './useAuthStore';
import { useUiStore } from './useUiStore';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface ResumeState {
  resumes: Resume[];
  loadingList: boolean;
  listError: string | null;
  activeResume: Resume | null;
  loadingActive: boolean;
  versions: ResumeVersion[];
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  past: Resume[];
  future: Resume[];
  loadResumes: (ctx: StorageContext) => Promise<void>;
  loadActiveResume: (ctx: StorageContext, id: string) => Promise<Resume | null>;
  createNewResume: (ctx: StorageContext, resume: Resume) => Promise<Resume>;
  mutateActiveResume: (ctx: StorageContext, updater: (prev: Resume) => Resume, recordHistory?: boolean) => void;
  undo: (ctx: StorageContext) => void;
  redo: (ctx: StorageContext) => void;
  renameResume: (ctx: StorageContext, id: string, title: string) => Promise<void>;
  toggleFavourite: (ctx: StorageContext, id: string) => Promise<void>;
  duplicateResume: (ctx: StorageContext, resume: Resume, customTitle?: string) => Promise<Resume>;
  removeResume: (ctx: StorageContext, id: string) => Promise<void>;
  saveVersion: (ctx: StorageContext, label: string) => Promise<ResumeVersion | null>;
  removeVersion: (ctx: StorageContext, versionId: string) => Promise<void>;
  restoreVersion: (ctx: StorageContext, version: ResumeVersion) => void;
  flushSave: (ctx: StorageContext) => Promise<void>;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let lastAutoCheckpointAt = 0;
let editsSinceCheckpoint = 0;
let activeLoadSeq = 0;
let workspaceSeq = 0;

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function recordLastOpenedResume(ctx: StorageContext, resumeId: string) {
  const authState = useAuthStore.getState();
  if (authState.profile?.lastResumeId === resumeId) return;
  useAuthStore.setState((s) => ({
    profile: s.profile ? { ...s.profile, lastResumeId: resumeId, updatedAt: Date.now() } : s.profile,
  }));
  void updateUserProfile(ctx, { lastResumeId: resumeId }).catch(() => {
    // Non-blocking background sync
  });
}

export const useResumeStore = create<ResumeState>((set, get) => ({
  resumes: [],
  loadingList: false,
  listError: null,
  activeResume: null,
  loadingActive: false,
  versions: [],
  saveStatus: 'idle',
  lastSavedAt: null,
  past: [],
  future: [],

  loadResumes: async (ctx) => {
    const workspace = workspaceSeq;
    set({ loadingList: true, listError: null });
    try {
      const list = await listResumes(ctx);
      if (workspace !== workspaceSeq) return;
      set({ resumes: list, loadingList: false });
    } catch (err) {
      if (workspace !== workspaceSeq) return;
      set({
        loadingList: false,
        listError: err instanceof Error ? err.message : 'Unable to load resumes.',
      });
    }
  },

  loadActiveResume: async (ctx, id) => {
    const seq = ++activeLoadSeq;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    editsSinceCheckpoint = 0;
    lastAutoCheckpointAt = Date.now();
    set({ loadingActive: true, past: [], future: [], saveStatus: 'idle' });
    try {
      const [resume, versions] = await Promise.all([
        getResumeById(ctx, id),
        listResumeVersions(ctx, id),
      ]);
      if (seq !== activeLoadSeq) return null;
      set({
        activeResume: resume,
        versions,
        loadingActive: false,
        lastSavedAt: resume?.updatedAt || null,
      });
      if (resume) {
        recordLastOpenedResume(ctx, resume.id);
      }
      return resume;
    } catch {
      if (seq !== activeLoadSeq) return null;
      set({ activeResume: null, versions: [], loadingActive: false });
      return null;
    }
  },

  createNewResume: async (ctx, resume) => {
    const created = await createResumeDoc(ctx, resume);
    set((s) => ({
      resumes: [created, ...s.resumes.filter((r) => r.id !== created.id)],
    }));
    recordLastOpenedResume(ctx, created.id);
    useUiStore.getState().trackEvent('resume_created', { template: created.templateId });
    return created;
  },

  mutateActiveResume: (ctx, updater, recordHistory = true) => {
    const current = get().activeResume;
    if (!current) return;
    const next = { ...updater(deepClone(current)), updatedAt: Date.now() };
    editsSinceCheckpoint += 1;
    set((s) => ({
      activeResume: next,
      resumes: s.resumes.map((r) => (r.id === next.id ? next : r)),
      past: recordHistory ? [...s.past.slice(-39), deepClone(current)] : s.past,
      future: recordHistory ? [] : s.future,
      saveStatus: 'saving',
    }));

    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void get().flushSave(ctx);
    }, 900);
  },

  flushSave: async (ctx) => {
    const workspace = workspaceSeq;
    const active = get().activeResume;
    if (!active) return;
    try {
      await updateResumeDoc(ctx, active.id, {
        title: active.title,
        favourite: active.favourite,
        templateId: active.templateId,
        design: active.design,
        sectionOrder: active.sectionOrder,
        hiddenSections: active.hiddenSections,
        content: active.content,
        jobDescriptionId: active.jobDescriptionId,
      });
      if (workspace !== workspaceSeq) return;
      const now = Date.now();
      set({ saveStatus: 'saved', lastSavedAt: now });
      recordLastOpenedResume(ctx, active.id);

      // Automatic draft checkpoint every 3 minutes of active editing (at least 6 edits)
      if (editsSinceCheckpoint >= 6 && now - lastAutoCheckpointAt >= 180_000) {
        editsSinceCheckpoint = 0;
        lastAutoCheckpointAt = now;
        const timeStr = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        void get().saveVersion(ctx, `Auto-saved draft · ${timeStr}`);
      }
    } catch {
      if (workspace !== workspaceSeq) return;
      set({ saveStatus: 'error' });
      useUiStore.getState().addToast({
        title: 'Could not sync changes',
        description: 'We will retry saving on your next edit.',
        variant: 'error',
      });
    }
  },

  undo: (ctx) => {
    const { past, activeResume } = get();
    if (past.length === 0 || !activeResume) return;
    const previous = past[past.length - 1];
    set((s) => ({
      activeResume: previous,
      resumes: s.resumes.map((r) => (r.id === previous.id ? previous : r)),
      past: s.past.slice(0, -1),
      future: [deepClone(activeResume), ...s.future.slice(0, 39)],
      saveStatus: 'saving',
    }));
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void get().flushSave(ctx);
    }, 900);
  },

  redo: (ctx) => {
    const { future, activeResume } = get();
    if (future.length === 0 || !activeResume) return;
    const next = future[0];
    set((s) => ({
      activeResume: next,
      resumes: s.resumes.map((r) => (r.id === next.id ? next : r)),
      past: [...s.past.slice(-39), deepClone(activeResume)],
      future: s.future.slice(1),
      saveStatus: 'saving',
    }));
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void get().flushSave(ctx);
    }, 900);
  },

  renameResume: async (ctx, id, title) => {
    const cleanTitle = title.trim() || 'Untitled Resume';
    const prevResumes = get().resumes;
    set((s) => ({
      resumes: s.resumes.map((r) => (r.id === id ? { ...r, title: cleanTitle, updatedAt: Date.now() } : r)),
      activeResume:
        s.activeResume && s.activeResume.id === id
          ? { ...s.activeResume, title: cleanTitle, updatedAt: Date.now() }
          : s.activeResume,
    }));
    try {
      await updateResumeDoc(ctx, id, { title: cleanTitle });
    } catch {
      set({ resumes: prevResumes });
      useUiStore.getState().addToast({ title: 'Rename failed', variant: 'error' });
    }
  },

  toggleFavourite: async (ctx, id) => {
    const target = get().resumes.find((r) => r.id === id);
    if (!target) return;
    const nextFav = !target.favourite;
    const prevResumes = get().resumes;
    set((s) => ({
      resumes: s.resumes.map((r) => (r.id === id ? { ...r, favourite: nextFav } : r)),
      activeResume:
        s.activeResume && s.activeResume.id === id
          ? { ...s.activeResume, favourite: nextFav }
          : s.activeResume,
    }));
    try {
      await updateResumeDoc(ctx, id, { favourite: nextFav });
    } catch {
      set({ resumes: prevResumes });
      useUiStore.getState().addToast({ title: 'Could not update favourite', variant: 'error' });
    }
  },

  duplicateResume: async (ctx, resume, customTitle) => {
    const copy: Resume = {
      ...deepClone(resume),
      id: createId('res'),
      title: customTitle || `${resume.title} (Copy)`,
      favourite: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const created = await createResumeDoc(ctx, copy);
    set((s) => ({ resumes: [created, ...s.resumes] }));
    return created;
  },

  removeResume: async (ctx, id) => {
    if (get().activeResume?.id === id && saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    const prevResumes = get().resumes;
    set((s) => ({
      resumes: s.resumes.filter((r) => r.id !== id),
      activeResume: s.activeResume?.id === id ? null : s.activeResume,
    }));
    try {
      await deleteResumeDoc(ctx, id);
    } catch {
      set({ resumes: prevResumes });
      useUiStore.getState().addToast({ title: 'Delete failed', variant: 'error' });
    }
  },

  saveVersion: async (ctx, label) => {
    const active = get().activeResume;
    if (!active) return null;
    try {
      const ver = await createResumeVersion(ctx, active, label);
      set((s) => ({ versions: [ver, ...s.versions].slice(0, 25) }));
      return ver;
    } catch {
      return null;
    }
  },

  removeVersion: async (ctx, versionId) => {
    const active = get().activeResume;
    if (!active) return;
    const prev = get().versions;
    set((s) => ({ versions: s.versions.filter((v) => v.id !== versionId) }));
    try {
      await deleteResumeVersion(ctx, active.id, versionId);
    } catch {
      set({ versions: prev });
      useUiStore.getState().addToast({ title: 'Could not remove snapshot', variant: 'error' });
    }
  },

  restoreVersion: (ctx, version) => {
    const active = get().activeResume;
    if (!active) return;
    get().mutateActiveResume(
      ctx,
      () => ({
        ...deepClone(version.snapshot),
        id: active.id,
        ownerId: active.ownerId,
        updatedAt: Date.now(),
      }),
      true
    );
  },
}));

// Clear previews and undo history when this tab changes workspace.
useAuthStore.subscribe((next, prev) => {
  if (next.user?.uid === prev.user?.uid && next.isGuest === prev.isGuest) return;
  workspaceSeq++;
  activeLoadSeq++;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  editsSinceCheckpoint = 0;
  lastAutoCheckpointAt = 0;
  useResumeStore.setState(useResumeStore.getInitialState(), true);
});
