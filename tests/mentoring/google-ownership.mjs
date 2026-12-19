import { db, ids } from './visitor-security.mjs';
import assert from 'node:assert/strict';

// Supabase links Google to the existing Auth UUID. Verify the application database
// still owns exactly the same records after that supported identity transition.
await db.exec('reset role');
await db.query("update auth.users set is_anonymous=false,email='verified-visitor@example.test',email_confirmed_at=now() where id=$1", [ids.visitor]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ids.visitor]);
await db.exec('set role authenticated');
const registered = (await db.query("select mentoring_visitor_register('verified-visitor@example.test') as result")).rows[0].result;
assert.equal(registered.userId, ids.visitor);
let state = (await db.query('select mentoring_state() as result')).rows[0].result;
assert.equal(state.profile.user_id, ids.visitor); assert.equal(state.tasks[0].title, 'Guest private task');
assert.equal(state.evidence.length, 1); assert.equal(state.isAdmin, false);
assert.equal((await db.query("select * from storage.objects where bucket_id='mentoring-files'")).rows.length, 1);
await assert.rejects(db.query("select mentoring_visitor_register('admin@example.test')"), /berbeda/);
await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ids.visitor2]); await db.exec('set role authenticated');
state = (await db.query('select mentoring_state() as result')).rows[0].result;
assert.equal(state.tasks.length, 0); assert.equal(state.evidence.length, 0); assert.equal(state.isAdmin, false);
console.log('GOOGLE OWNERSHIP PASS linked UUID retains profile, tasks and private attachments; typed admin email gives no privileges; another guest cannot claim history');
await db.close();
