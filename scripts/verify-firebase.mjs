// Run only with Firebase emulators: no live credentials, endpoints or records.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'vite';
import { connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { connectFirestoreEmulator, terminate } from 'firebase/firestore';
import { deleteApp } from 'firebase/app';

const project = 'demo-resumecraft';
const authHost = '127.0.0.1:19099';
const storeHost = '127.0.0.1:18080';
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, authHost);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, storeHost);
assert.equal(process.env.GCLOUD_PROJECT, project);
const server = await createServer({
  configFile: false, envDir: false, server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  define: {
    'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(project),
    'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify('demo-only'),
  },
});
const { auth, db } = await server.ssrLoadModule('/src/services/firebase.ts');
assert.equal(auth.app.options.projectId, project);
connectAuthEmulator(auth, 'http://' + authHost, { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 18080);
const localStorage = new Map();
globalThis.localStorage = { getItem: k => localStorage.get(k) ?? null, setItem: (k,v) => localStorage.set(k,v), removeItem: k => localStorage.delete(k) };
try {
  const records = await server.ssrLoadModule('/src/services/dataService.ts');
  const { createSampleResume } = await server.ssrLoadModule('/src/types/sampleResumes.ts');
  const { useAuthStore } = await server.ssrLoadModule('/src/stores/useAuthStore.ts');
  const email = randomUUID() + '@example.test';
  const password = randomUUID();
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  const response = await fetch('http://' + authHost + '/identitytoolkit.googleapis.com/v1/accounts:update', {
    method: 'POST', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ localId: user.uid, emailVerified: true }),
  });
  assert.equal(response.ok, true);
  const signedIn = await signInWithEmailAndPassword(auth, email, password);
  assert.equal(signedIn.user.emailVerified, true);
  const ctx = { uid: user.uid, isGuest: false };
  const profile = await records.ensureUserProfile(ctx, { displayName: 'Demo', email });
  useAuthStore.setState({ user: signedIn.user, profile, isGuest: false, emailUnverified: false });
  const resume = await records.createResumeDoc(ctx, createSampleResume(ctx.uid));
  for (let i = 0; i < 51; i++) await records.createResumeVersion(ctx, resume, 'Example ' + i);
  const archive = await records.exportAllUserData(ctx);
  assert.equal(archive.versions[resume.id].length, 51);
  await useAuthStore.getState().deleteAccountAndData();
  assert.equal(auth.currentUser, null);
  const accounts = await fetch('http://' + authHost + '/identitytoolkit.googleapis.com/v1/projects/' + project + '/accounts:lookup', {
    method: 'POST', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' },
    body: JSON.stringify({ localId: [ctx.uid] }),
  });
  assert.ok(accounts.ok);
  assert.ok(!(await accounts.json()).users?.some(u => u.localId === ctx.uid));
  const root = 'http://' + storeHost + '/v1/projects/' + project + '/databases/(default)/documents/users/' + ctx.uid;
  for (const path of ['', '/resumes/' + resume.id, '/resumes/' + resume.id + '/versions']) {
    const res = await fetch(root + path, { headers: { authorization: 'Bearer owner' } });
    if (path.endsWith('/versions')) {
      assert.ok(res.ok);
      assert.equal((await res.json()).documents?.length ?? 0, 0);
    } else assert.equal(res.status, 404);
  }
  console.log('PASS Firebase Auth, profile, resume, 51 versions, export and account deletion');
} finally {
  await terminate(db);
  await deleteApp(auth.app);
  await server.close();
}
