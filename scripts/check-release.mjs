// Run in the intended deployment environment. Never echo values.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
const env = process.env;
const errors = [];
const fallback = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url)));
const value = key => env[key]?.trim() || '';
for (const key of ['APP_URL', 'FIREBASE_PROJECT_ID', 'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_SUPPORT_EMAIL', 'SUPABASE_URL', 'ADMIN_EMAILS', 'ADMIN_SESSION_SECRET', 'ADMIN_TOTP_SECRET']) {
  if (!value(key)) errors.push('Missing ' + key);
}
if (value('FIREBASE_PROJECT_ID') !== value('VITE_FIREBASE_PROJECT_ID')) errors.push('Firebase project IDs differ');
if (value('FIREBASE_PROJECT_ID') === fallback.projectId && !value('VITE_FIREBASE_DATABASE_ID') &&
    fallback.firestoreDatabaseId && fallback.firestoreDatabaseId !== '(default)') {
  errors.push('Explicitly choose VITE_FIREBASE_DATABASE_ID for the existing named database');
}
if (!/^https:\/\/[^/?#\s]+\/?$/.test(value('APP_URL'))) errors.push('APP_URL must be an HTTPS origin');
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(value('SUPABASE_URL'))) errors.push('Check hosted Supabase project URL');
if (!value('SUPABASE_SUPPORT_SECRET_KEY') && !value('SUPABASE_SERVICE_ROLE_KEY')) errors.push('Missing server-only Supabase credential');
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value('VITE_SUPPORT_EMAIL'))) errors.push('Check public support email');
if (value('RAZORPAY_KEY_ID').startsWith('rzp_live_')) errors.push('Remove live checkout credentials during free rollout');
for (const key of Object.keys(env)) {
  if (/^VITE_.*(SECRET|PASSWORD|SERVICE_ROLE|PRIVATE_KEY|ADMIN_|GEMINI|GROQ|OPENROUTER)/.test(key) && value(key)) {
    errors.push('Remove private client variable ' + key);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else console.log('Release configuration present. Verify project ownership and access separately.');
