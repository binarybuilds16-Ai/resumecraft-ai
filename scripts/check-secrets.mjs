// Local pattern check. Never print matching values, even in CI.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
function git(...args) { try { return execFileSync('git', args, {maxBuffer: 64*1024*1024}); } catch { throw new Error('Git object scan failed'); } }
const seen = new Set();
const patterns = {
  credential: /(?:gh[pousr]_[\w]{30,}|github_pat_[\w]{40,}|AKIA[A-Z0-9]{16}|sk-(?:proj-|or-v1-)?[\w-]{24,}|gsk_\w{30,}|sb_secret_[\w-]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/,
  googleClientOrKey: /AIza[\w-]{35}/,
  assignment: /(?:secret|password|private_key|api_key|service_role_key|ai_api_token)["']?\s*[:=]\s*["'][^"'\s]{18,}["']/i,
};
function check(path, data, ref) {
  if (data.includes(0)) return;
  for (const [name, re] of Object.entries(patterns)) {
    if (re.test(data.toString())) console.log(ref, path, name);
  }
}
for (const rev of git('rev-list','--all').toString().trim().split('\n')) {
  for (const row of git('ls-tree','-r',rev).toString().trim().split('\n')) {
    const [meta,path] = row.split('\t');
    const id = meta.split(' ')[2];
    if (seen.has(id)) continue;
    seen.add(id);
    if (/(^|\/)\.env($|\.(?!example$))|\.(pem|p12|key)$|service.account.*json/i.test(path)) console.log(rev.slice(0,8),path,'sensitive filename');
    check(path,git('cat-file','blob',id),rev.slice(0,8));
  }
}
for (const file of readdirSync('.').filter(f=>/^\.env($|\.)/.test(f))) {
  for (const line of readFileSync(file,'utf8').split('\n')) {
    const key = line.split('=')[0].trim();
    if (/^VITE_\w*(SECRET|PASSWORD|PRIVATE|SERVICE_ROLE|ADMIN|AI_API|GEMINI|GROQ|OPENROUTER)/.test(key)) console.log(file,key,'review public variable');
  }
}
console.log('Unique Git objects checked:',seen.size);
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = entry.parentPath + '/' + entry.name;
  if (/^\.env|\.(map|pem|key|p12)$/.test(entry.name)) console.log(file, 'review build artifact');
  check(file, readFileSync(file), 'build');
}
