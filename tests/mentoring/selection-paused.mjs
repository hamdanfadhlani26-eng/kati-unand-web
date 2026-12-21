import { db, ids, expertIds } from './expert-security.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration = name => fs.readFileSync(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8');
const as = async role => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ids[role] || '']); await db.exec('set role ' + (role === 'anon' ? 'anon' : 'authenticated')); };
await db.exec('reset role');
await db.exec(migration('20261217_mentor_auto_publication.sql'));
await db.exec(migration('20261219_professional_mentor_registration.sql'));
await as('participant');
const request = (await db.query("select mentoring_expert_action('expert_request',null,$1::jsonb) as result", [JSON.stringify({expert_id:expertIds.unlinked,interest:'Engineering',goal:'Existing request before pause',availability:'Sunday'})])).rows[0].result.id;
await db.exec('reset role');
const before = (await db.query('select count(*) as n from mentoring_requests')).rows[0].n;
const pause = migration('20261220_pause_mentor_selection.sql');
await db.exec(pause); await db.exec(pause);
for (const role of ['participant', 'admin', 'outsider']) {
    await as(role);
    for (const [fn, action] of [['mentoring_expert_action','expert_request'], ['mentoring_match_action','mentor_request']]) {
        await assert.rejects(db.query(`select ${fn}($1,$2,$3::jsonb)`,[action,ids.mentor,JSON.stringify({expert_id:expertIds.supply,interest:'PPIC',goal:'New request while paused',availability:'Saturday'})]), /Pemilihan mentor oleh mentee belum dibuka/);
    }
}
await as('anon'); assert.equal((await db.query('select mentoring_selection_open() as enabled')).rows[0].enabled, false);
await as('participant');
assert.ok((await db.query('select mentoring_expert_state() as result')).rows[0].result.expertProfiles.length);
assert.ok((await db.query('select mentoring_match_state() as result')).rows[0].result.mentorRequests.some(r=>r.id===request));
await as('admin');
await db.query("select mentoring_match_action('request_review',$1,$2::jsonb)",[request,JSON.stringify({decision:'rejected',note:'Existing request can still be reviewed'})]);
await db.exec('reset role');
assert.equal((await db.query('select count(*) as n from mentoring_requests')).rows[0].n,before);
assert.equal((await db.query('select status from mentoring_requests where id=$1',[request])).rows[0].status,'rejected');
ids.professional='00000000-0000-4000-8000-000000000030';
await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'professional@example.test',now())",[ids.professional]);
await as('professional');
await db.query('select mentoring_register_professional($1::jsonb,null)',[JSON.stringify({nama:'Professional Mentor',jabatan:'Director',perusahaan:'Example Company',specialties:['PPIC'],consent:true})]);
assert.ok((await db.query('select mentoring_state() as result')).rows[0].result.mentors.some(m=>m.user_id===ids.professional&&m.status==='pending'));
console.log('PAUSE PASS both request RPCs blocked, catalog and existing reviews preserved, mentor registration available, migration rerunnable');
await db.close();
