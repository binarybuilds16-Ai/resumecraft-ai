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
  Claim,
  createId,
  JobApplication,
  JobMatchRecord,
  PortfolioConfig,
  Resume,
  sanitizeExternalUrl,
  sanitizeHexColor,
  SourceDocument,
} from '../types/resume';
import { db, handleFirestoreError, OperationType, timestampToMillis } from './firebase';
import {
  clearGuestWorkspace,
  getGuestWorkspace,
  GUEST_STORAGE_KEY,
  GuestWorkspace,
  saveGuestWorkspace,
  StorageContext,
  stripUndefined,
} from './guestVaultService';
import { readEncryptedLocalJson } from './localVault';
import {
  createResumeDoc,
  createResumeVersion,
  deleteResumeDoc,
  listResumes,
  updateUserProfile,
} from './resumesService';

export async function listClaims(ctx: StorageContext): Promise<Claim[]> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    return [...ws.claims].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  const path = `users/${ctx.uid}/claims`;
  try {
    const q = query(
      collection(db, 'users', ctx.uid, 'claims'),
      where('ownerId', '==', ctx.uid),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<Claim, 'id' | 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: timestampToMillis(data.createdAt),
        updatedAt: timestampToMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createClaimDoc(ctx: StorageContext, claim: Claim): Promise<Claim> {
  const now = Date.now();
  const normalized: Claim = {
    ...claim,
    ownerId: ctx.uid,
    title: claim.title.trim().slice(0, 180) || 'Untitled Claim',
    subtitle: claim.subtitle?.slice(0, 180),
    dateRange: claim.dateRange?.slice(0, 80),
    details: claim.details?.slice(0, 2000),
    sourceSnippet: claim.sourceSnippet?.slice(0, 1000),
    linkedClaimIds: (claim.linkedClaimIds || []).slice(0, 30),
    createdAt: now,
    updatedAt: now,
  };

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.claims = [normalized, ...ws.claims];
    await saveGuestWorkspace(ws);
    return normalized;
  }

  const path = `users/${ctx.uid}/claims/${claim.id}`;
  try {
    await setDoc(
      doc(db, 'users', ctx.uid, 'claims', claim.id),
      stripUndefined({
        ownerId: ctx.uid,
        type: normalized.type,
        title: normalized.title,
        ...(normalized.subtitle ? { subtitle: normalized.subtitle } : {}),
        ...(normalized.dateRange ? { dateRange: normalized.dateRange } : {}),
        ...(normalized.details ? { details: normalized.details } : {}),
        ...(normalized.sourceId ? { sourceId: normalized.sourceId.slice(0, 128) } : {}),
        ...(normalized.sourceName ? { sourceName: normalized.sourceName.slice(0, 180) } : {}),
        ...(normalized.sourceSnippet ? { sourceSnippet: normalized.sourceSnippet } : {}),
        origin: normalized.origin,
        confidence: normalized.confidence,
        status: normalized.status,
        linkedClaimIds: normalized.linkedClaimIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClaimDoc(
  ctx: StorageContext,
  claimId: string,
  patch: Partial<
    Pick<
      Claim,
      'type' | 'title' | 'subtitle' | 'dateRange' | 'details' | 'status' | 'confidence' | 'linkedClaimIds'
    >
  >
): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.claims = ws.claims.map((c) =>
      c.id === claimId ? { ...c, ...patch, updatedAt: Date.now() } : c
    );
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/claims/${claimId}`;
  try {
    await updateDoc(
      doc(db, 'users', ctx.uid, 'claims', claimId),
      stripUndefined({
        ...(patch.type !== undefined ? { type: patch.type } : {}),
        ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 180) || 'Untitled Claim' } : {}),
        ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle.slice(0, 180) } : {}),
        ...(patch.dateRange !== undefined ? { dateRange: patch.dateRange.slice(0, 80) } : {}),
        ...(patch.details !== undefined ? { details: patch.details.slice(0, 2000) } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.confidence !== undefined ? { confidence: patch.confidence } : {}),
        ...(patch.linkedClaimIds !== undefined ? { linkedClaimIds: patch.linkedClaimIds.slice(0, 30) } : {}),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClaimDoc(ctx: StorageContext, claimId: string): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.claims = ws.claims.filter((c) => c.id !== claimId);
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/claims/${claimId}`;
  try {
    await deleteDoc(doc(db, 'users', ctx.uid, 'claims', claimId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSourceDoc(
  ctx: StorageContext,
  source: Omit<SourceDocument, 'ownerId' | 'uploadedAt'>
): Promise<SourceDocument> {
  const full: SourceDocument = {
    ...source,
    ownerId: ctx.uid,
    fileName: source.fileName.slice(0, 200),
    mimeType: source.mimeType.slice(0, 120),
    textHash: source.textHash.slice(0, 128),
    uploadedAt: Date.now(),
  };

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.sources = [full, ...ws.sources];
    await saveGuestWorkspace(ws);
    return full;
  }

  const path = `users/${ctx.uid}/sources/${source.id}`;
  try {
    await setDoc(doc(db, 'users', ctx.uid, 'sources', source.id), {
      ownerId: ctx.uid,
      fileName: full.fileName,
      mimeType: full.mimeType,
      textHash: full.textHash,
      uploadedAt: serverTimestamp(),
    });
    return full;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createJobMatchDoc(
  ctx: StorageContext,
  job: Omit<JobMatchRecord, 'ownerId' | 'createdAt'>
): Promise<JobMatchRecord> {
  const full: JobMatchRecord = {
    ...job,
    ownerId: ctx.uid,
    title: job.title.trim().slice(0, 160) || 'Target Role',
    company: job.company?.slice(0, 160),
    description: job.description.slice(0, 15000),
    matchedKeywords: job.matchedKeywords.slice(0, 100),
    missingKeywords: job.missingKeywords.slice(0, 100),
    createdAt: Date.now(),
  };

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.jobs = [full, ...ws.jobs];
    await saveGuestWorkspace(ws);
    return full;
  }

  const path = `users/${ctx.uid}/jobs/${job.id}`;
  try {
    await setDoc(
      doc(db, 'users', ctx.uid, 'jobs', job.id),
      stripUndefined({
        ownerId: ctx.uid,
        resumeId: full.resumeId,
        title: full.title,
        ...(full.company ? { company: full.company } : {}),
        description: full.description,
        matchPercent: Math.max(0, Math.min(100, Math.round(full.matchPercent))),
        matchedKeywords: full.matchedKeywords,
        missingKeywords: full.missingKeywords,
        createdAt: serverTimestamp(),
      })
    );
    return full;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listApplications(ctx: StorageContext): Promise<JobApplication[]> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    return [...(ws.applications || [])].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  const path = `users/${ctx.uid}/applications`;
  try {
    const q = query(
      collection(db, 'users', ctx.uid, 'applications'),
      where('ownerId', '==', ctx.uid),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: timestampToMillis(data.createdAt),
        updatedAt: timestampToMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createApplicationDoc(
  ctx: StorageContext,
  app: Omit<JobApplication, 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<JobApplication> {
  const now = Date.now();
  const sanitizedJobUrl = app.jobUrl ? sanitizeExternalUrl(app.jobUrl)?.slice(0, 400) : undefined;
  const full: JobApplication = {
    ...app,
    ownerId: ctx.uid,
    company: app.company.trim().slice(0, 160),
    role: app.role.trim().slice(0, 160),
    location: app.location?.trim().slice(0, 120) || undefined,
    jobUrl: sanitizedJobUrl || undefined,
    appliedDate: app.appliedDate?.trim().slice(0, 30) || undefined,
    deadlineDate: app.deadlineDate?.trim().slice(0, 30) || undefined,
    reminderNote: app.reminderNote?.trim().slice(0, 240) || undefined,
    notes: app.notes?.trim().slice(0, 2000) || undefined,
    sourceResumeId: app.sourceResumeId?.slice(0, 128) || undefined,
    frozenResume: app.frozenResume ? (JSON.parse(JSON.stringify(app.frozenResume)) as Resume) : undefined,
    frozenAt: app.frozenResume ? app.frozenAt || now : undefined,
    createdAt: now,
    updatedAt: now,
  };

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.applications = [full, ...(ws.applications || [])];
    await saveGuestWorkspace(ws);
    return full;
  }

  const path = `users/${ctx.uid}/applications/${app.id}`;
  try {
    await setDoc(
      doc(db, 'users', ctx.uid, 'applications', app.id),
      stripUndefined({
        ownerId: ctx.uid,
        company: full.company,
        role: full.role,
        ...(full.location ? { location: full.location } : {}),
        ...(full.jobUrl ? { jobUrl: full.jobUrl } : {}),
        status: full.status,
        ...(full.appliedDate ? { appliedDate: full.appliedDate } : {}),
        ...(full.deadlineDate ? { deadlineDate: full.deadlineDate } : {}),
        ...(full.reminderNote ? { reminderNote: full.reminderNote } : {}),
        ...(full.notes ? { notes: full.notes } : {}),
        ...(full.sourceResumeId ? { sourceResumeId: full.sourceResumeId } : {}),
        ...(full.frozenResume ? { frozenResume: full.frozenResume, frozenAt: full.frozenAt } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return full;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateApplicationDoc(
  ctx: StorageContext,
  appId: string,
  patch: Partial<
    Pick<
      JobApplication,
      | 'company'
      | 'role'
      | 'location'
      | 'jobUrl'
      | 'status'
      | 'appliedDate'
      | 'deadlineDate'
      | 'reminderNote'
      | 'notes'
      | 'sourceResumeId'
      | 'frozenResume'
      | 'frozenAt'
    >
  >
): Promise<void> {
  const sanitizedPatchJobUrl =
    patch.jobUrl !== undefined ? sanitizeExternalUrl(patch.jobUrl)?.slice(0, 400) || '' : undefined;

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.applications = (ws.applications || []).map((a) =>
      a.id === appId
        ? {
            ...a,
            ...patch,
            ...(sanitizedPatchJobUrl !== undefined ? { jobUrl: sanitizedPatchJobUrl || undefined } : {}),
            frozenResume: a.frozenResume || patch.frozenResume,
            frozenAt: a.frozenAt || patch.frozenAt,
            updatedAt: Date.now(),
          }
        : a
    );
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/applications/${appId}`;
  try {
    await updateDoc(
      doc(db, 'users', ctx.uid, 'applications', appId),
      stripUndefined({
        ...(patch.company !== undefined ? { company: patch.company.trim().slice(0, 160) } : {}),
        ...(patch.role !== undefined ? { role: patch.role.trim().slice(0, 160) } : {}),
        ...(patch.location !== undefined ? { location: patch.location.trim().slice(0, 120) } : {}),
        ...(sanitizedPatchJobUrl !== undefined ? { jobUrl: sanitizedPatchJobUrl } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.appliedDate !== undefined ? { appliedDate: patch.appliedDate.trim().slice(0, 30) } : {}),
        ...(patch.deadlineDate !== undefined ? { deadlineDate: patch.deadlineDate.trim().slice(0, 30) } : {}),
        ...(patch.reminderNote !== undefined ? { reminderNote: patch.reminderNote.trim().slice(0, 240) } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes.trim().slice(0, 2000) } : {}),
        ...(patch.sourceResumeId !== undefined ? { sourceResumeId: patch.sourceResumeId.slice(0, 128) } : {}),
        ...(patch.frozenResume !== undefined
          ? {
              frozenResume: JSON.parse(JSON.stringify(patch.frozenResume)) as Resume,
              frozenAt: patch.frozenAt || Date.now(),
            }
          : {}),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteApplicationDoc(ctx: StorageContext, appId: string): Promise<void> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.applications = (ws.applications || []).filter((a) => a.id !== appId);
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `users/${ctx.uid}/applications/${appId}`;
  try {
    await deleteDoc(doc(db, 'users', ctx.uid, 'applications', appId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function sanitizePortfolioSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60);
}

export async function listUserPortfolios(ctx: StorageContext): Promise<PortfolioConfig[]> {
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    return [...(ws.portfolios || [])].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  const path = 'portfolios';
  try {
    const q = query(collection(db, 'portfolios'), where('ownerId', '==', ctx.uid), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<PortfolioConfig, 'createdAt' | 'updatedAt'>),
        slug: d.id,
        createdAt: timestampToMillis(data.createdAt),
        updatedAt: timestampToMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getPublicPortfolioBySlug(slug: string): Promise<PortfolioConfig | null> {
  const clean = sanitizePortfolioSlug(slug);
  if (clean.length < 3) return null;

  try {
    const ws = await readEncryptedLocalJson<GuestWorkspace>(GUEST_STORAGE_KEY);
    if (ws) {
      const localMatch = (ws.portfolios || []).find((p) => p.slug === clean && p.published);
      if (localMatch) return localMatch;
    }
  } catch {
    // ignore
  }

  try {
    const snap = await getDoc(doc(db, 'portfolios', clean));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...(data as Omit<PortfolioConfig, 'createdAt' | 'updatedAt'>),
      slug: snap.id,
      createdAt: timestampToMillis(data.createdAt),
      updatedAt: timestampToMillis(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function savePortfolioDoc(
  ctx: StorageContext,
  portfolio: Omit<PortfolioConfig, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isExisting = false
): Promise<PortfolioConfig> {
  const cleanSlug = sanitizePortfolioSlug(portfolio.slug);
  if (cleanSlug.length < 3) {
    throw new Error('Portfolio URL slug must be at least 3 characters (letters, numbers, hyphens).');
  }
  const now = Date.now();
  const sanitizedSnapshot = JSON.parse(JSON.stringify(portfolio.resumeSnapshot)) as Resume;
  if (!portfolio.showEmail && sanitizedSnapshot.content?.personal) {
    sanitizedSnapshot.content.personal.email = '';
  }
  if (!portfolio.showPhone && sanitizedSnapshot.content?.personal) {
    sanitizedSnapshot.content.personal.phone = '';
  }
  const safeAccent = sanitizeHexColor(portfolio.accent, '#0F6B4F');

  const full: PortfolioConfig = {
    ...portfolio,
    slug: cleanSlug,
    ownerId: ctx.uid,
    accent: safeAccent,
    headline: portfolio.headline?.trim().slice(0, 180) || undefined,
    bio: portfolio.bio?.trim().slice(0, 1500) || undefined,
    sourceResumeId: portfolio.sourceResumeId?.slice(0, 128) || undefined,
    resumeSnapshot: sanitizedSnapshot,
    createdAt: now,
    updatedAt: now,
  };

  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    const others = (ws.portfolios || []).filter((p) => p.slug !== cleanSlug);
    ws.portfolios = [full, ...others];
    await saveGuestWorkspace(ws);
    return full;
  }

  const path = `portfolios/${cleanSlug}`;
  const ref = doc(db, 'portfolios', cleanSlug);
  try {
    if (isExisting) {
      await updateDoc(
        ref,
        stripUndefined({
          published: Boolean(full.published),
          recruiterModeDefault: Boolean(full.recruiterModeDefault),
          showEmail: Boolean(full.showEmail),
          showPhone: Boolean(full.showPhone),
          accent: safeAccent,
          ...(full.headline !== undefined ? { headline: full.headline } : {}),
          ...(full.bio !== undefined ? { bio: full.bio } : {}),
          ...(full.sourceResumeId !== undefined ? { sourceResumeId: full.sourceResumeId } : {}),
          resumeSnapshot: full.resumeSnapshot,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        ref,
        stripUndefined({
          slug: cleanSlug,
          ownerId: ctx.uid,
          published: Boolean(full.published),
          recruiterModeDefault: Boolean(full.recruiterModeDefault),
          showEmail: Boolean(full.showEmail),
          showPhone: Boolean(full.showPhone),
          accent: safeAccent,
          ...(full.headline ? { headline: full.headline } : {}),
          ...(full.bio ? { bio: full.bio } : {}),
          ...(full.sourceResumeId ? { sourceResumeId: full.sourceResumeId } : {}),
          resumeSnapshot: full.resumeSnapshot,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return full;
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deletePortfolioDoc(ctx: StorageContext, slug: string): Promise<void> {
  const clean = sanitizePortfolioSlug(slug);
  if (ctx.isGuest) {
    const ws = await getGuestWorkspace(ctx.uid);
    ws.portfolios = (ws.portfolios || []).filter((p) => p.slug !== clean);
    await saveGuestWorkspace(ws);
    return;
  }

  const path = `portfolios/${clean}`;
  try {
    await deleteDoc(doc(db, 'portfolios', clean));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function exportAllUserData(ctx: StorageContext): Promise<Record<string, unknown>> {
  if (ctx.isGuest) {
    return (await getGuestWorkspace(ctx.uid)) as unknown as Record<string, unknown>;
  }
  const [resumes, claims, applications, portfolios] = await Promise.all([
    listResumes(ctx),
    listClaims(ctx),
    listApplications(ctx),
    listUserPortfolios(ctx),
  ]);
  const profileSnap = await getDoc(doc(db, 'users', ctx.uid));
  return {
    exportedAt: new Date().toISOString(),
    profile: profileSnap.exists() ? profileSnap.data() : null,
    resumes,
    claims,
    applications,
    portfolios,
  };
}

export async function deleteAllUserData(ctx: StorageContext): Promise<void> {
  if (ctx.isGuest) {
    await clearGuestWorkspace();
    return;
  }
  const resumes = await listResumes(ctx);
  for (const r of resumes) {
    await deleteResumeDoc(ctx, r.id);
  }
  const [claimsSnap, sourcesSnap, jobsSnap, appsSnap, portfoliosSnap] = await Promise.all([
    getDocs(query(collection(db, 'users', ctx.uid, 'claims'), where('ownerId', '==', ctx.uid), limit(100))),
    getDocs(query(collection(db, 'users', ctx.uid, 'sources'), where('ownerId', '==', ctx.uid), limit(100))),
    getDocs(query(collection(db, 'users', ctx.uid, 'jobs'), where('ownerId', '==', ctx.uid), limit(100))),
    getDocs(query(collection(db, 'users', ctx.uid, 'applications'), where('ownerId', '==', ctx.uid), limit(100))),
    getDocs(query(collection(db, 'portfolios'), where('ownerId', '==', ctx.uid), limit(10))),
  ]);
  const batch = writeBatch(db);
  claimsSnap.docs.forEach((d) => batch.delete(d.ref));
  sourcesSnap.docs.forEach((d) => batch.delete(d.ref));
  jobsSnap.docs.forEach((d) => batch.delete(d.ref));
  appsSnap.docs.forEach((d) => batch.delete(d.ref));
  portfoliosSnap.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'users', ctx.uid));
  await batch.commit();
}

export async function migrateGuestWorkspaceToCloud(uid: string): Promise<number> {
  let ws: GuestWorkspace | null = null;
  try {
    ws = await readEncryptedLocalJson<GuestWorkspace>(GUEST_STORAGE_KEY);
  } catch {
    return 0;
  }
  if (!ws) return 0;

  const hasResumes = Array.isArray(ws.resumes) && ws.resumes.length > 0;
  const hasClaims = Array.isArray(ws.claims) && ws.claims.length > 0;
  const hasApps = Array.isArray(ws.applications) && ws.applications.length > 0;

  if (!hasResumes && !hasClaims && !hasApps) {
    return 0;
  }

  const cloudCtx: StorageContext = { uid, isGuest: false };
  let migratedResumes = 0;

  try {
    if (ws.profile?.aiConsent) {
      await updateUserProfile(cloudCtx, { aiConsent: true });
    }

    for (const resume of ws.resumes || []) {
      const migratedId = resume.id || createId('res');
      await createResumeDoc(cloudCtx, {
        ...resume,
        id: migratedId,
        ownerId: uid,
      });
      migratedResumes += 1;

      const resumeVersions = ws.versions?.[resume.id] || [];
      for (const ver of resumeVersions.slice(0, 5)) {
        await createResumeVersion(
          cloudCtx,
          { ...ver.snapshot, id: migratedId, ownerId: uid },
          ver.label || 'Migrated guest snapshot'
        );
      }
    }

    for (const claim of (ws.claims || []).slice(0, 50)) {
      await createClaimDoc(cloudCtx, {
        ...claim,
        id: claim.id || createId('clm'),
        ownerId: uid,
      });
    }

    for (const app of (ws.applications || []).slice(0, 30)) {
      await createApplicationDoc(cloudCtx, {
        ...app,
        id: app.id || createId('app'),
      });
    }

    await clearGuestWorkspace();
    return migratedResumes;
  } catch {
    return migratedResumes;
  }
}
