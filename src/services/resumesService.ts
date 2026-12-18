import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createDefaultResume,
  createId,
  Resume,
  ResumeVersion,
  sanitizeHexColor,
  UserProfile,
} from '../types/resume';
import { db, handleFirestoreError, OperationType, timestampToMillis } from './firebase';
import {
  getGuestWorkspace,
  saveGuestWorkspace,
  StorageContext,
  stripUndefined,
} from './guestVaultService';

export async function ensureUserProfile(
  ctx: StorageContext,
  defaults: { displayName: string; email: string }
): Promise<UserProfile> {
  if (ctx.isGuest) {
    return (await getGuestWorkspace(ctx.uid)).profile;
  }

  const path = `users/${ctx.uid}`;
  const ref = doc(db, 'users', ctx.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: ctx.uid,
        displayName: String(data.displayName || defaults.displayName || 'ResumeCraft Member'),
        email: String(data.email || defaults.email || ''),
        theme: (data.theme as UserProfile['theme']) || 'system',
        goal: (data.goal as UserProfile['goal']) || 'fresher',
        aiConsent: Boolean(data.aiConsent),
        aiUsageDate: typeof data.aiUsageDate === 'string' ? data.aiUsageDate : undefined,
        aiUsageCount: typeof data.aiUsageCount === 'number' ? data.aiUsageCount : 0,
        lastResumeId: typeof data.lastResumeId === 'string' ? data.lastResumeId : undefined,
        createdAt: timestampToMillis(data.createdAt),
        updatedAt: timestampToMillis(data.updatedAt),
      };
    }

    const themePref = (localStorage.getItem('resumecraft_theme') as UserProfile['theme']) || 'system';
    const payload = {
      uid: ctx.uid,
      displayName: (defaults.displayName || 'ResumeCraft Member').slice(0, 120),
      email: (defaults.email || '').slice(0, 254),
      theme: themePref,
      goal: 'fresher' as const,
      aiConsent: false,
      aiUsageDate: new Date().toISOString().slice(0, 10),
      aiUsageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      uid: ctx.uid,
      displayName: payload.displayName,
      email: payload.email,
      theme: payload.theme,
      goal: payload.goal,
      aiConsent: payload.aiConsent,
      aiUsageDate: payload.aiUsageDate,
      aiUsageCount: 0,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  ctx: StorageContext,
  patch: Partial<Pick<UserProfile, 'displayName' | 'theme' | 'goal' | 'aiConsent' | 'lastResumeId'>>
): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.profile = { ...ws.profile, ...patch, updatedAt: Date.now() };
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}`;
  try {
    const cleanPatch = stripUndefined({
      ...(patch.displayName !== undefined ? { displayName: patch.displayName.slice(0, 120) } : {}),
      ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
      ...(patch.goal !== undefined ? { goal: patch.goal } : {}),
      ...(patch.aiConsent !== undefined ? { aiConsent: patch.aiConsent } : {}),
      ...(patch.lastResumeId !== undefined ? { lastResumeId: patch.lastResumeId.slice(0, 128) } : {}),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', ctx.uid), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listResumes(ctx: StorageContext): Promise<Resume[]> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    return [...ws.resumes].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  const path = `users/${ctx.uid}/resumes`;
  try {
    const q = query(
      collection(db, 'users', ctx.uid, 'resumes'),
      where('ownerId', '==', ctx.uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Resume, 'id' | 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: timestampToMillis(data.createdAt),
        updatedAt: timestampToMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getResumeById(ctx: StorageContext, resumeId: string): Promise<Resume | null> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    return ws.resumes.find((r) => r.id === resumeId) || null;
  }

  const path = `users/${ctx.uid}/resumes/${resumeId}`;
  try {
    const snap = await getDoc(doc(db, 'users', ctx.uid, 'resumes', resumeId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...(data as Omit<Resume, 'id' | 'createdAt' | 'updatedAt'>),
      id: snap.id,
      createdAt: timestampToMillis(data.createdAt),
      updatedAt: timestampToMillis(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createResumeDoc(ctx: StorageContext, resume: Resume): Promise<Resume> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    if (ws.resumes.length >= 5) {
      throw new Error('GUEST_LIMIT');
    }
    const clean = { ...resume, ownerId: ctx.uid, createdAt: Date.now(), updatedAt: Date.now() };
    ws.resumes = [clean, ...ws.resumes];
    await saveGuestWorkspace(ws);
    return clean;
  }

  const path = `users/${ctx.uid}/resumes/${resume.id}`;
  try {
    const docPayload = stripUndefined({
      ownerId: ctx.uid,
      title: resume.title.trim().slice(0, 140) || 'Untitled Resume',
      favourite: Boolean(resume.favourite),
      templateId: resume.templateId,
      design: stripUndefined({
        font: resume.design.font,
        fontSize: resume.design.fontSize,
        accent: sanitizeHexColor(resume.design.accent, '#0F6B4F'),
        spacing: resume.design.spacing,
        pageLimit: resume.design.pageLimit,
        paperSize: resume.design.paperSize || 'A4',
        ...(resume.design.headerAlign ? { headerAlign: resume.design.headerAlign } : {}),
        ...(resume.design.bodyAlign ? { bodyAlign: resume.design.bodyAlign } : {}),
        ...(resume.design.boldHeadings !== undefined ? { boldHeadings: Boolean(resume.design.boldHeadings) } : {}),
        ...(resume.design.boldTitles !== undefined ? { boldTitles: Boolean(resume.design.boldTitles) } : {}),
        ...(resume.design.italicSubtitles !== undefined ? { italicSubtitles: Boolean(resume.design.italicSubtitles) } : {}),
        ...(resume.design.underlineHeadings !== undefined ? { underlineHeadings: Boolean(resume.design.underlineHeadings) } : {}),
        ...(resume.design.showPhoto !== undefined ? { showPhoto: Boolean(resume.design.showPhoto) } : {}),
        ...(resume.design.photoShape ? { photoShape: resume.design.photoShape } : {}),
      }),
      sectionOrder: resume.sectionOrder.slice(0, 20),
      hiddenSections: resume.hiddenSections.slice(0, 20),
      content: resume.content,
      ...(resume.jobDescriptionId ? { jobDescriptionId: resume.jobDescriptionId.slice(0, 128) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', ctx.uid, 'resumes', resume.id), docPayload);
    return { ...resume, ownerId: ctx.uid, updatedAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateResumeDoc(
  ctx: StorageContext,
  resumeId: string,
  patch: Partial<
    Pick<
      Resume,
      | 'title'
      | 'favourite'
      | 'templateId'
      | 'design'
      | 'sectionOrder'
      | 'hiddenSections'
      | 'content'
      | 'jobDescriptionId'
    >
  >
): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.resumes = ws.resumes.map((r) =>
      r.id === resumeId ? { ...r, ...patch, updatedAt: Date.now() } : r
    );
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/resumes/${resumeId}`;
  try {
    const cleanPatch = stripUndefined({
      ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 140) || 'Untitled Resume' } : {}),
      ...(patch.favourite !== undefined ? { favourite: Boolean(patch.favourite) } : {}),
      ...(patch.templateId !== undefined ? { templateId: patch.templateId } : {}),
      ...(patch.design !== undefined
        ? {
            design: stripUndefined({
              font: patch.design.font,
              fontSize: patch.design.fontSize,
              accent: sanitizeHexColor(patch.design.accent, '#0F6B4F'),
              spacing: patch.design.spacing,
              pageLimit: patch.design.pageLimit,
              paperSize: patch.design.paperSize || 'A4',
              ...(patch.design.headerAlign ? { headerAlign: patch.design.headerAlign } : {}),
              ...(patch.design.bodyAlign ? { bodyAlign: patch.design.bodyAlign } : {}),
              ...(patch.design.boldHeadings !== undefined ? { boldHeadings: Boolean(patch.design.boldHeadings) } : {}),
              ...(patch.design.boldTitles !== undefined ? { boldTitles: Boolean(patch.design.boldTitles) } : {}),
              ...(patch.design.italicSubtitles !== undefined ? { italicSubtitles: Boolean(patch.design.italicSubtitles) } : {}),
              ...(patch.design.underlineHeadings !== undefined ? { underlineHeadings: Boolean(patch.design.underlineHeadings) } : {}),
              ...(patch.design.showPhoto !== undefined ? { showPhoto: Boolean(patch.design.showPhoto) } : {}),
              ...(patch.design.photoShape ? { photoShape: patch.design.photoShape } : {}),
            }),
          }
        : {}),
      ...(patch.sectionOrder !== undefined ? { sectionOrder: patch.sectionOrder.slice(0, 20) } : {}),
      ...(patch.hiddenSections !== undefined ? { hiddenSections: patch.hiddenSections.slice(0, 20) } : {}),
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.jobDescriptionId !== undefined
        ? { jobDescriptionId: patch.jobDescriptionId.slice(0, 128) }
        : {}),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', ctx.uid, 'resumes', resumeId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResumeDoc(ctx: StorageContext, resumeId: string): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.resumes = ws.resumes.filter((r) => r.id !== resumeId);
    delete ws.versions[resumeId];
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/resumes/${resumeId}`;
  try {
    const versionsSnap = await getDocs(
      query(
        collection(db, 'users', ctx.uid, 'resumes', resumeId, 'versions'),
        where('ownerId', '==', ctx.uid),
        limit(50)
      )
    );
    const batch = writeBatch(db);
    versionsSnap.docs.forEach((v) => batch.delete(v.ref));
    batch.delete(doc(db, 'users', ctx.uid, 'resumes', resumeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listResumeVersions(
  ctx: StorageContext,
  resumeId: string
): Promise<ResumeVersion[]> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    return [...(ws.versions[resumeId] || [])].sort((a, b) => b.createdAt - a.createdAt);
  }

  const path = `users/${ctx.uid}/resumes/${resumeId}/versions`;
  try {
    const q = query(
      collection(db, 'users', ctx.uid, 'resumes', resumeId, 'versions'),
      where('ownerId', '==', ctx.uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        resumeId: String(data.resumeId),
        label: String(data.label),
        snapshot: data.snapshot as Resume,
        createdAt: timestampToMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createResumeVersion(
  ctx: StorageContext,
  resume: Resume,
  label: string
): Promise<ResumeVersion> {
  const versionId = createId('ver');
  const now = Date.now();
  const version: ResumeVersion = {
    id: versionId,
    ownerId: ctx.uid,
    resumeId: resume.id,
    label: label.trim().slice(0, 140) || 'Saved version',
    snapshot: JSON.parse(JSON.stringify(resume)) as Resume,
    createdAt: now,
  };

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    const existing = ws.versions[resume.id] || [];
    ws.versions[resume.id] = [version, ...existing].slice(0, 20);
    await saveGuestWorkspace(ws);
    return version;
  }

  const path = `users/${ctx.uid}/resumes/${resume.id}/versions/${versionId}`;
  try {
    await setDoc(
      doc(db, 'users', ctx.uid, 'resumes', resume.id, 'versions', versionId),
      stripUndefined({
        ownerId: ctx.uid,
        resumeId: resume.id,
        label: version.label,
        snapshot: version.snapshot,
        createdAt: serverTimestamp(),
      })
    );
    return version;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResumeVersion(
  ctx: StorageContext,
  resumeId: string,
  versionId: string
): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.versions[resumeId] = (ws.versions[resumeId] || []).filter((v) => v.id !== versionId);
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/resumes/${resumeId}/versions/${versionId}`;
  try {
    await deleteDoc(doc(db, 'users', ctx.uid, 'resumes', resumeId, 'versions', versionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function createBlankResumeForContext(ctx: StorageContext, title?: string): Resume {
  return createDefaultResume(ctx.uid, 'fresher', title || 'Untitled Resume');
}
