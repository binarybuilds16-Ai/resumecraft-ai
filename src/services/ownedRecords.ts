import {
  collection, documentId, getDocsFromServer, limit, orderBy, query,
  startAfter, where, writeBatch, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, timestampToMillis } from './firebase';
import { recordPages } from './recordPages';

export type WorkspaceCollection = 'resumes' | 'claims' | 'sources' | 'jobs' | 'applications' | 'portfolios'
  | { versionsOf: string };

export function ownedPages(uid: string, records: WorkspaceCollection) {
  const ref = typeof records !== 'string'
    ? collection(db, 'users', uid, 'resumes', records.versionsOf, 'versions')
    : records === 'portfolios' ? collection(db, 'portfolios') : collection(db, 'users', uid, records);
  return recordPages<QueryDocumentSnapshot>(async (after, size) => {
    const request = query(ref, where('ownerId', '==', uid), orderBy(documentId()),
      ...(after ? [startAfter(after)] : []), limit(size));
    return (await getDocsFromServer(request)).docs;
  });
}

export async function exportRecords(uid: string, records: WorkspaceCollection) {
  const rows = [];
  for await (const page of ownedPages(uid, records)) {
    for (const item of page) {
      const data = item.data();
      for (const field of ['createdAt', 'updatedAt']) {
        if (data[field] != null) data[field] = timestampToMillis(data[field]);
      }
      rows.push({ ...data, id: item.id });
    }
  }
  return rows;
}

export async function deleteRecords(uid: string, records: Exclude<WorkspaceCollection, 'resumes'>) {
  for await (const page of ownedPages(uid, records)) {
    const batch = writeBatch(db);
    for (const item of page) batch.delete(item.ref);
    await batch.commit();
  }
}
