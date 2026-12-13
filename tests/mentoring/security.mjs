import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const db = new PGlite();
const checks=[];
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,storage to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
create table public.talent_pool(id uuid primary key default gen_random_uuid(),nama text,email text,no_hp text,
 foto_url text,deskripsi_diri text,final_project text,experience jsonb,bidang_minat text[],cv_url text,linkedin_url text,
 instagram_url text,consent boolean,created_at timestamptz default now(),portfolio text,wa_number text,edit_pin text,angkatan text,updated_at timestamptz);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
grant all on storage.objects to anon,authenticated;
create policy old_broad_storage on storage.objects for all to anon,authenticated using(true) with check(true);
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
`);
await db.exec(fs.readFileSync(new URL('../../supabase/migrations/20261213_mentoring.sql',import.meta.url),'utf8'));
checks.push('Migration applies to PostgreSQL');
const ids={admin:'00000000-0000-4000-8000-000000000001',mentor:'00000000-0000-4000-8000-000000000002',participant:'00000000-0000-4000-8000-000000000003',outsider:'00000000-0000-4000-8000-000000000004',unconfirmed:'00000000-0000-4000-8000-000000000005'};
for(const [role,id] of Object.entries(ids))await db.query('insert into auth.users values($1,$2,$3)',[id,`${role}@example.test`,role==='unconfirmed'?null:new Date().toISOString()]);
await db.exec("insert into mentoring_admins(email) values('admin@example.test'); insert into talent_pool(nama,email,no_hp,consent,edit_pin) values('Existing Participant','participant@example.test','123',true,'private-pin')");
const as=async(role)=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[role]||'']);await db.exec(`set role ${role==='anon'?'anon':'authenticated'}`);};
const action=async(name,id,data={})=>(await db.query('select mentoring_action($1,$2,$3::jsonb) as result',[name,id,JSON.stringify(data)])).rows[0].result;
const state=async()=>(await db.query('select mentoring_state() as state')).rows[0].state;
const reject=async(name,fn,match)=>{await assert.rejects(fn,match);checks.push(name);};
await as('unconfirmed');await reject('Unconfirmed account denied',state,/konfirmasi/);
await as('anon');await reject('Anonymous mentoring access denied',state,/permission denied/);
await as('participant');let s=await state();assert.equal(s.profile.nama,'Existing Participant');assert.equal(s.profile.user_id,ids.participant);assert.ok(!('edit_pin' in s.profile));checks.push('Verified email claims existing talent profile without exposing edit PIN');
const profile=name=>({nama:name,no_hp:'123',consent:true,experience:[{role:'Engineer',tempat:'Example'}],bidang_minat:['Teknik Industri']});
for(const who of ['admin','mentor','outsider']){await as(who);await action('profile_save',null,profile(who));}
await as('participant');await action('profile_save',null,{...profile('Participant'),user_id:ids.admin,email:'admin@example.test'});s=await state();assert.equal(s.profile.email,'participant@example.test');assert.equal(s.profile.user_id,ids.participant);checks.push('Client cannot change profile ownership or verified email');
await reject('Direct talent modification denied',()=>db.query('update talent_pool set user_id=$1',[ids.admin]),/permission denied/);
await reject('Direct admin escalation denied',()=>db.query("insert into mentoring_admins values('participant@example.test',now())"),/permission denied/);
await as('anon');const rows=(await db.query('select * from talent_directory')).rows;assert.ok(rows.length>=4);assert.ok(!('email' in rows[0])&&!('no_hp' in rows[0])&&!('edit_pin' in rows[0]));checks.push('Public directory excludes authentication/contact verification fields');
await as('mentor');await action('mentor_apply',null,{expertise:'Engineering',experience:'Ten years of process engineering',evidence_url:'https://example.test/portfolio',availability:'Two hours each week',capacity:8});
await reject('Mentor cannot approve own registration',()=>action('mentor_review',ids.mentor,{decision:'pass',note:'self'}),/pengelola/);
await as('admin');for(let i=0;i<3;i++)await action('mentor_review',ids.mentor,{decision:'pass',note:`Review ${i+1}`});
const program={title:'Process improvement',audience:'Early career',skill:'Analysis',problem:'Process bottleneck',scope:'Synthetic dataset',deliverable:'Report and dashboard',rubric:'Traceable analysis',capacity:2,deadline:'2035-01-01T00:00:00Z',weeks:6,sessions:[{title:'Brief',starts_at:'2035-01-10T12:00:00Z',minutes:90,qa_minutes:20,meeting_url:'https://meet.example.test/private'},{title:'Final',starts_at:'2035-02-10T12:00:00Z',minutes:90,qa_minutes:20,meeting_url:'https://meet.example.test/private-final'}]};
await as('mentor');await reject('Invalid registration deadline denied',()=>action('program_save',null,{...program,deadline:'2000-01-01T00:00:00Z'}),/masa depan/);
const pid=(await action('program_save',null,program)).id;
await reject('Mentor cannot publish own program',()=>action('program_review',pid,{decision:'published',note:'self'}),/ditinjau/);
await as('admin');await action('program_review',pid,{decision:'published',note:'Complete and permitted'});
await as('participant');s=await state();assert.ok(s.sessions.every(x=>x.meeting_url===''));assert.ok(!('evidence_url' in s.mentors[0]));checks.push('Meeting links and mentor review evidence remain private');
const eid=(await action('enroll',pid,{goal:'Learn analysis'})).id;
await reject('Duplicate enrollment denied',()=>action('enroll',pid,{goal:'Duplicate'}),/sudah memiliki/);
await as('admin');await reject('Open cohort cannot be curated',()=>action('curate',eid,{decision:'accepted',note:'fit'}),/Tutup pendaftaran/);
await as('outsider');const other=(await action('enroll',pid,{goal:'Learn'})).id;
await as('admin');await reject('Capacity is enforced in database',()=>action('enroll',pid,{goal:'Over quota'}),/kuota penuh/);await action('curate',eid,{decision:'accepted',note:'Relevant goals'});
await reject('Admin cannot impersonate either commitment',()=>action('commit',eid,{hours:2,note:'Pretend'}),/mentor\/peserta/);
await as('participant');await action('commit',eid,{hours:2,note:'I agree'});s=await state();assert.equal(s.projects.length,0);checks.push('One-sided commitment does not activate project');
await as('mentor');await action('commit',eid,{hours:2,note:'I will mentor'});
await as('participant');s=await state();assert.equal(s.projects.length,1);assert.ok(s.sessions.every(x=>x.meeting_url));const project=s.projects[0],milestones=s.milestones;checks.push('Two distinct commitments activate project and reveal meeting links');
await as('outsider');s=await state();assert.equal(s.projects.length,0);assert.ok(s.sessions.every(x=>x.meeting_url===''));checks.push('Other participant cannot read project or meeting links');
await reject('Other participant cannot submit project',()=>action('submit',milestones[0].id,{result:'x',reflection:'x'}),/Hanya peserta/);
await as('participant');await reject('Milestones must be sequential',()=>action('submit',milestones[1].id,{result:'x',reflection:'x'}),/tahap sebelumnya/);
await reject('Cannot attach someone else’s object',()=>action('submit',milestones[0].id,{result:'x',reflection:'x',file_path:ids.mentor+'/secret.pdf'}),/Berkas bukan/);
for(let i=0;i<4;i++){
 await as('participant');await action('submit',milestones[i].id,{result:'Detailed result',reflection:'Lessons learned',file_path:ids.participant+`/result${i}.pdf`});
 await reject('Participant cannot approve own work',()=>action('review_submission',milestones[i].id,{decision:'accepted',note:'x',rubric:'x'}),/Hanya mentor/);
 await as('mentor');if(i===0){await action('review_submission',milestones[i].id,{decision:'revision',note:'Expand evidence',rubric:'Needs analysis'});await as('participant');await action('submit',milestones[i].id,{result:'Revised result',reflection:'New lessons',file_path:ids.participant+'/result0-v2.pdf'});await as('mentor');}
 await action('review_submission',milestones[i].id,{decision:'accepted',note:'Good analysis',rubric:'Criteria met'});
}
await as('participant');s=await state();assert.equal(s.projects[0].status,'completed');assert.equal(s.evidence[0].status,'pending');assert.equal(s.submissions.length,5);checks.push('Revisions retained; completion creates separate pending portfolio evidence');
await as('admin');await reject('Appreciation requires evaluations',()=>action('appreciation',project.id,{note:'Complete'}),/Evaluasi/);
for(const who of ['participant','mentor']){await as(who);await action('evaluation',project.id,{rating:5,reflection:'Useful program'});}
await as('admin');await reject('Appreciation requires attendance',()=>action('appreciation',project.id,{note:'Complete'}),/Kehadiran/);
await db.exec('reset role');await db.query("update mentoring_sessions set starts_at=now()-interval '2 days'+(case when title='Final' then interval '1 day' else interval '0' end) where program_id=$1",[pid]);
await as('mentor');s=await state();for(const session of s.sessions)await action('attendance',project.id,{session_id:session.id,present:true,note:'Attended'});
await as('admin');await action('appreciation',project.id,{note:'All requirements checked'});await as('participant');s=await state();assert.equal(s.enrollments[0].status,'completed');assert.equal(s.appreciations.length,1);checks.push('Appreciation requires real commitments, completed work, both evaluations and attendance');
await db.exec('reset role');await db.query("insert into storage.objects(bucket_id,name) values('mentoring-files',$1),('mentoring-files',$2)",[ids.participant+'/result0-v2.pdf',ids.mentor+'/private.pdf']);
await as('anon');assert.equal((await db.query("select * from storage.objects where bucket_id='mentoring-files'")).rows.length,0);checks.push('Legacy broad policy cannot expose new private files anonymously');
await as('outsider');assert.equal((await db.query("select * from storage.objects where bucket_id='mentoring-files'")).rows.length,0);checks.push('Other users cannot read private attachments');
await as('mentor');assert.equal((await db.query("select * from storage.objects where bucket_id='mentoring-files'")).rows.length,2);checks.push('Assigned mentor can read submitted attachments and own files');
await reject('File overwrite blocked despite broad legacy policy',()=>db.query("insert into storage.objects(bucket_id,name) values('mentoring-files',$1)",[ids.participant+'/forged.pdf']),/row-level security/);
await db.exec('reset role');await db.exec(fs.readFileSync(new URL('../../supabase/migrations/20261213_mentoring.sql',import.meta.url),'utf8'));checks.push('Migration is rerunnable without data loss');
await as('participant');assert.equal((await state()).projects.length,1);
for(const check of checks)console.log('PASS',check);
if (import.meta.url === pathToFileURL(process.argv[1]).href) await db.close();
export { db, ids };
