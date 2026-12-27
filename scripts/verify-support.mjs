// npm install --prefix .cache/integration --ignore-scripts @electric-sql/pglite@0.3.16
// node scripts/verify-support.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '../.cache/integration/node_modules/@electric-sql/pglite/dist/index.js';
import { supportStore } from '../server/supportStore.ts';

const pg = new PGlite();
const env = { SUPABASE_URL: 'https://demo.invalid', SUPABASE_SUPPORT_SECRET_KEY: 'sb_secret_' + randomUUID() };
const sql = await readFile(new URL('../supabase/support-only.sql', import.meta.url), 'utf8');
try {
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await pg.exec(sql);
  await pg.exec(sql);
  await pg.exec('set role service_role');
  // Simulate the REST transport. Exercise real Postgres constraints, grants and persistence.
  const request = async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    assert.equal(pathname, '/rest/v1/feedback_tickets');
    assert.equal(options.headers.apikey, env.SUPABASE_SUPPORT_SECRET_KEY);
    assert.ok(!options.headers.Authorization);
    const data = options.body && JSON.parse(options.body);
    let result;
    if (options.method === 'POST') {
      result = await pg.query('insert into feedback_tickets (id,user_id,email,category,subject,message,status,admin_note) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *',
        [data.id,data.user_id,data.email,data.category,data.subject,data.message,data.status,data.admin_note]);
    } else if (options.method === 'PATCH') {
      result = await pg.query('update feedback_tickets set status=$1,admin_note=$2,updated_at=$3 where id=$4 returning *',
        [data.status,data.admin_note,data.updated_at,searchParams.get('id').slice(3)]);
    } else {
      result = await pg.query('select * from feedback_tickets order by created_at desc,id asc limit 80');
    }
    return Response.json(result.rows);
  };
  const ticket = { id: randomUUID(), uid: 'guest_example', email: 'guest@example.test',
    category: 'general', subject: 'Support request', message: 'Synthetic request', status: 'open', adminNote: '' };
  assert.ok(await supportStore(env, request).insert(ticket));
  const fresh = supportStore(env, request);
  assert.equal((await fresh.list())[0].id, ticket.id);
  assert.equal((await fresh.update(ticket.id, 'resolved', 'Verified')).status, 'resolved');
  assert.equal((await supportStore(env, request).list())[0].adminNote, 'Verified');
  assert.equal(await fresh.update(randomUUID(), 'resolved', ''), undefined);
  await assert.rejects(supportStore(env, async () => new Response(null, { status: 503 })).list());
  console.log('PASS support SQL, repeat migration, ticket creation, fresh read, update, missing ticket and outage handling');
} finally {
  await pg.close();
}
