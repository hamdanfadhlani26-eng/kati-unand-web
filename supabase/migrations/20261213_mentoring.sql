-- Alumnova mentoring production. Run as project owner in Supabase SQL Editor.
-- Does not import demo data. Existing talent rows are retained and linked on verified sign-in.
begin;

alter table public.talent_pool add column if not exists user_id uuid references auth.users(id);
alter table public.talent_pool add column if not exists mentoring_goal text not null default '';
alter table public.talent_pool add column if not exists target_role text not null default '';
alter table public.talent_pool add column if not exists career_stage text not null default 'Awal karier';
create unique index if not exists talent_pool_user_id_unique on public.talent_pool(user_id) where user_id is not null;

create table if not exists public.mentoring_admins (
  email text primary key check(email=lower(trim(email))), created_at timestamptz not null default now()
);
create table if not exists public.mentoring_mentors (
  user_id uuid primary key references auth.users(id), expertise text not null, experience text not null,
  evidence_url text not null, availability text not null, capacity integer not null check(capacity between 1 and 30),
  status text not null default 'pending' check(status in ('pending','revision','rejected','approved')),
  identity_checked boolean not null default false, expertise_checked boolean not null default false,
  review_note text not null default '', updated_at timestamptz not null default now()
);
create table if not exists public.mentoring_programs (
  id uuid primary key default gen_random_uuid(), mentor_id uuid not null references public.mentoring_mentors(user_id),
  title text not null, audience text not null, skill text not null, problem text not null, scope text not null,
  deliverable text not null, rubric text not null, capacity integer not null check(capacity between 1 and 30),
  deadline timestamptz not null, weeks integer not null check(weeks in (4,6,8)),
  status text not null default 'pending' check(status in ('pending','revision','published','closed','archived')),
  review_note text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.mentoring_sessions (
  id uuid primary key default gen_random_uuid(), program_id uuid not null references public.mentoring_programs(id),
  title text not null, starts_at timestamptz not null, minutes integer not null check(minutes between 30 and 240),
  qa_minutes integer not null check(qa_minutes >= 10 and qa_minutes < minutes),
  meeting_url text not null default '', unique(program_id, starts_at)
);
create table if not exists public.mentoring_enrollments (
  id uuid primary key default gen_random_uuid(), program_id uuid not null references public.mentoring_programs(id),
  participant_id uuid not null references auth.users(id), goal text not null,
  status text not null default 'applied' check(status in ('applied','accepted','waitlisted','rejected','active','completed','withdrawn')),
  curation_note text not null default '', mentor_confirmed boolean not null default false,
  participant_confirmed boolean not null default false, mentor_hours integer, participant_hours integer,
  mentor_note text not null default '', participant_note text not null default '', created_at timestamptz not null default now(),
  unique(program_id, participant_id)
);
create index if not exists mentoring_enrollment_participant on public.mentoring_enrollments(participant_id);
create table if not exists public.mentoring_projects (
  id uuid primary key default gen_random_uuid(), enrollment_id uuid not null unique references public.mentoring_enrollments(id),
  status text not null default 'active' check(status in ('active','completed')), created_at timestamptz not null default now()
);
create table if not exists public.mentoring_milestones (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references public.mentoring_projects(id),
  position integer not null check(position between 1 and 4), title text not null, due_at timestamptz not null,
  status text not null default 'pending' check(status in ('pending','submitted','revision','accepted')),
  unique(project_id,position)
);
create table if not exists public.mentoring_submissions (
  id uuid primary key default gen_random_uuid(), milestone_id uuid not null references public.mentoring_milestones(id),
  version integer not null, result text not null, reflection text not null, url text not null default '',
  file_path text not null default '', author_id uuid not null references auth.users(id), created_at timestamptz not null default now(),
  unique(milestone_id, version)
);
create table if not exists public.mentoring_reviews (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null unique references public.mentoring_submissions(id),
  reviewer_id uuid not null references auth.users(id), decision text not null check(decision in ('revision','accepted')),
  note text not null, rubric text not null, created_at timestamptz not null default now()
);
create table if not exists public.mentoring_evidence (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
  project_id uuid unique references public.mentoring_projects(id), title text not null, skill text not null,
  description text not null, url text not null default '', file_path text not null default '',
  status text not null default 'pending' check(status in ('pending','revision','reviewed')),
  review_note text not null default '', reviewer_id uuid references auth.users(id), updated_at timestamptz not null default now()
);
create table if not exists public.mentoring_questions (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references public.mentoring_projects(id),
  author_id uuid not null references auth.users(id), question text not null, answer text not null default '',
  answered_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.mentoring_tasks (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
  title text not null, done boolean not null default false, created_at timestamptz not null default now()
);
create table if not exists public.mentoring_attendance (
  session_id uuid not null references public.mentoring_sessions(id), enrollment_id uuid not null references public.mentoring_enrollments(id),
  present boolean not null, note text not null default '', recorded_by uuid not null references auth.users(id),
  primary key(session_id,enrollment_id)
);
create table if not exists public.mentoring_evaluations (
  enrollment_id uuid not null references public.mentoring_enrollments(id), author_id uuid not null references auth.users(id),
  rating integer not null check(rating between 1 and 5), reflection text not null, created_at timestamptz not null default now(),
  primary key(enrollment_id, author_id)
);
create table if not exists public.mentoring_appreciations (
  id uuid primary key default gen_random_uuid(), project_id uuid not null unique references public.mentoring_projects(id),
  issued_by uuid not null references auth.users(id), note text not null,
  mentor_name text not null, participant_name text not null, program_title text not null, issued_at timestamptz not null default now()
);
create table if not exists public.mentoring_audit (
  id uuid primary key default gen_random_uuid(), actor_id uuid not null references auth.users(id),
  action text not null, object_id uuid, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
alter table public.mentoring_audit add column if not exists details jsonb not null default '{}'::jsonb;

-- All application mutations go through the narrowly authorized RPC below.
-- This removes earlier unrestricted talent_pool policies while retaining all rows.
do $$ declare t text; p record; begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='talent_pool' loop
    execute format('drop policy %I on public.talent_pool',p.policyname);
  end loop;
  foreach t in array array['talent_pool','mentoring_admins','mentoring_mentors','mentoring_programs','mentoring_sessions',
    'mentoring_enrollments','mentoring_projects','mentoring_milestones','mentoring_submissions','mentoring_reviews',
    'mentoring_evidence','mentoring_questions','mentoring_tasks','mentoring_attendance','mentoring_evaluations','mentoring_appreciations','mentoring_audit'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
  end loop;
end $$;

-- Only consented display fields are public. Email, phone used for verification, and edit_pin are excluded.
create or replace view public.talent_directory with (security_barrier=true) as
select id,user_id,nama,angkatan,foto_url,deskripsi_diri,final_project,experience,bidang_minat,cv_url,
       linkedin_url,instagram_url,portfolio,wa_number,created_at,updated_at
from public.talent_pool where consent is true;
revoke all on public.talent_directory from public,anon,authenticated;
grant select on public.talent_directory to anon,authenticated;

create or replace function public.mentoring_actor() returns uuid language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); begin
  if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null) then
    raise exception 'Masuk dengan email yang sudah dikonfirmasi.' using errcode='42501';
  end if; return u;
end $$;
create or replace function public.mentoring_is_admin() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from auth.users u join public.mentoring_admins a on a.email=lower(trim(u.email))
where u.id=auth.uid() and u.email_confirmed_at is not null);
$$;
create or replace function public.mentoring_text(d jsonb,k text,max_len integer default 3000) returns text language plpgsql immutable set search_path='' as $$
declare v text:=trim(coalesce(d->>k,'')); begin
 if length(v)=0 or length(v)>max_len then raise exception 'Kolom % wajib diisi (maksimal % karakter).',k,max_len; end if; return v;
end $$;
create or replace function public.mentoring_url(v text) returns text language plpgsql immutable set search_path='' as $$
begin v:=trim(coalesce(v,'')); if length(v)>2000 or (v<>'' and v !~* '^https?://[^[:space:]]+$') then raise exception 'Tautan harus berupa URL http/https yang valid.'; end if; return v; end $$;

create or replace function public.mentoring_claim_profile() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); mail text; n integer; begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
  if exists(select 1 from public.talent_pool where user_id=u) then return; end if;
  select lower(trim(email)) into mail from auth.users where id=u;
  select count(*) into n from public.talent_pool where lower(trim(email))=mail;
  if n>1 then raise exception 'Ada lebih dari satu profil dengan email ini. Hubungi pengelola untuk penyatuan data.'; end if;
  if exists(select 1 from public.talent_pool where lower(trim(email))=mail and user_id is not null and user_id<>u) then
    raise exception 'Profil ini sudah terhubung ke akun lain. Hubungi pengelola.'; end if;
  update public.talent_pool set user_id=u where lower(trim(email))=mail and user_id is null;
end $$;

create or replace function public.mentoring_state() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); result jsonb; begin
  perform public.mentoring_claim_profile();
  with accessible_enrollments as (
    select e.* from public.mentoring_enrollments e join public.mentoring_programs p on p.id=e.program_id
    where admin or e.participant_id=u or p.mentor_id=u
  ), accessible_projects as (
    select p.* from public.mentoring_projects p join accessible_enrollments e on e.id=p.enrollment_id
  ), accessible_milestones as (
    select m.* from public.mentoring_milestones m join accessible_projects p on p.id=m.project_id
  ), accessible_programs as (
    select p.* from public.mentoring_programs p where admin or p.mentor_id=u or p.status in ('published','closed')
      or exists(select 1 from accessible_enrollments e where e.program_id=p.id)
  ) select jsonb_build_object(
    'version',1,'isAdmin',admin,'userId',u,
    'profile',(select to_jsonb(t)-'edit_pin' from public.talent_pool t where t.user_id=u),
    'people',coalesce((select jsonb_agg(jsonb_build_object('user_id',t.user_id,'nama',t.nama,'foto_url',t.foto_url,'angkatan',t.angkatan))
      from public.talent_pool t where t.user_id is not null and (admin or t.user_id=u
        or exists(select 1 from public.mentoring_mentors m where m.user_id=t.user_id and m.status='approved')
        or exists(select 1 from accessible_enrollments e where e.participant_id=t.user_id))), '[]'::jsonb),
    'mentors',coalesce((select jsonb_agg(case when admin or m.user_id=u then to_jsonb(m) else to_jsonb(m)-'evidence_url'-'review_note' end) from public.mentoring_mentors m where admin or m.user_id=u or m.status='approved'),'[]'::jsonb),
    'programs',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('applicant_count',(select count(*) from public.mentoring_enrollments e where e.program_id=p.id and e.status not in ('withdrawn','rejected')))) from accessible_programs p),'[]'::jsonb),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('meeting_url',case when admin or p.mentor_id=u
       or exists(select 1 from accessible_enrollments e where e.program_id=p.id and e.participant_id=u and e.status in ('active','completed'))
       then s.meeting_url else '' end)) from public.mentoring_sessions s join accessible_programs p on p.id=s.program_id),'[]'::jsonb),
    'enrollments',coalesce((select jsonb_agg(to_jsonb(e)) from accessible_enrollments e),'[]'::jsonb),
    'projects',coalesce((select jsonb_agg(to_jsonb(p)) from accessible_projects p),'[]'::jsonb),
    'milestones',coalesce((select jsonb_agg(to_jsonb(m) order by m.position) from accessible_milestones m),'[]'::jsonb),
    'submissions',coalesce((select jsonb_agg(to_jsonb(s) order by s.version) from public.mentoring_submissions s join accessible_milestones m on m.id=s.milestone_id),'[]'::jsonb),
    'reviews',coalesce((select jsonb_agg(to_jsonb(r)) from public.mentoring_reviews r join public.mentoring_submissions s on s.id=r.submission_id join accessible_milestones m on m.id=s.milestone_id),'[]'::jsonb),
    'evidence',coalesce((select jsonb_agg(to_jsonb(e)) from public.mentoring_evidence e where e.owner_id=u or admin),'[]'::jsonb),
    'questions',coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at) from public.mentoring_questions q join accessible_projects p on p.id=q.project_id),'[]'::jsonb),
    'tasks',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.mentoring_tasks t where t.owner_id=u),'[]'::jsonb),
    'attendance',coalesce((select jsonb_agg(to_jsonb(a)) from public.mentoring_attendance a join accessible_enrollments e on e.id=a.enrollment_id),'[]'::jsonb),
    'evaluations',coalesce((select jsonb_agg(to_jsonb(a)) from public.mentoring_evaluations a join accessible_enrollments e on e.id=a.enrollment_id),'[]'::jsonb),
    'appreciations',coalesce((select jsonb_agg(to_jsonb(a)) from public.mentoring_appreciations a join accessible_projects p on p.id=a.project_id),'[]'::jsonb),
    'audit',coalesce((select jsonb_agg(to_jsonb(a)) from (select * from public.mentoring_audit where admin order by created_at desc limit 50) a),'[]'::jsonb)
  ) into result; return result;
end $$;

create or replace function public.mentoring_action(p_action text,p_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); mail text;
 prog public.mentoring_programs%rowtype; enr public.mentoring_enrollments%rowtype; proj public.mentoring_projects%rowtype;
 mile public.mentoring_milestones%rowtype; sub public.mentoring_submissions%rowtype; mentor public.mentoring_mentors%rowtype;
 obj uuid:=p_id; choice text; note text; item jsonb; first_time timestamptz; last_time timestamptz; prev_time timestamptz;
 ts timestamptz; n integer; hours integer; paths text; labels text[]:=array['Brief & tujuan','Rencana kerja','Analisis & pengerjaan','Presentasi & refleksi'];
begin
 if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>100000 then raise exception 'Payload tidak valid.'; end if;
 perform public.mentoring_claim_profile();
 if p_action='profile_save' then
  select lower(trim(email)) into mail from auth.users where id=u;
  if jsonb_typeof(coalesce(p_data->'bidang_minat','[]'))<>'array' or jsonb_typeof(coalesce(p_data->'experience','[]'))<>'array' then raise exception 'Format pengalaman/minat tidak valid.'; end if;
  if jsonb_array_length(coalesce(p_data->'experience','[]'))>4 then raise exception 'Maksimal empat pengalaman.'; end if;
  if not exists(select 1 from public.talent_pool where user_id=u) then
    insert into public.talent_pool(user_id,nama,email,no_hp,consent) values(u,public.mentoring_text(p_data,'nama',150),mail,coalesce(p_data->>'no_hp',''),false);
  end if;
  update public.talent_pool set nama=public.mentoring_text(p_data,'nama',150),email=mail,no_hp=left(coalesce(p_data->>'no_hp',''),30),
    wa_number=left(coalesce(p_data->>'wa_number',''),30),angkatan=left(coalesce(p_data->>'angkatan',''),10),
    deskripsi_diri=left(coalesce(p_data->>'deskripsi_diri',''),2000),final_project=left(coalesce(p_data->>'final_project',''),2000),
    portfolio=left(coalesce(p_data->>'portfolio',''),2000),linkedin_url=public.mentoring_url(p_data->>'linkedin_url'),
    instagram_url=public.mentoring_url(p_data->>'instagram_url'),foto_url=public.mentoring_url(p_data->>'foto_url'),cv_url=public.mentoring_url(p_data->>'cv_url'),
    bidang_minat=(jsonb_populate_record(null::public.talent_pool,jsonb_build_object('bidang_minat',coalesce(p_data->'bidang_minat','[]')))).bidang_minat,
    experience=(jsonb_populate_record(null::public.talent_pool,jsonb_build_object('experience',coalesce(p_data->'experience','[]')))).experience,
    consent=coalesce((p_data->>'consent')::boolean,false),mentoring_goal=left(coalesce(p_data->>'mentoring_goal',''),2000),
    target_role=left(coalesce(p_data->>'target_role',''),150),career_stage=left(coalesce(p_data->>'career_stage','Awal karier'),100),updated_at=now() where user_id=u;
 elsif p_action='mentor_apply' then
  if not exists(select 1 from public.talent_pool where user_id=u) then raise exception 'Lengkapi profil Talent Pool terlebih dahulu.'; end if;
  if exists(select 1 from public.mentoring_mentors where user_id=u and status='approved') then raise exception 'Anda sudah menjadi mentor aktif.'; end if;
  insert into public.mentoring_mentors(user_id,expertise,experience,evidence_url,availability,capacity)
    values(u,public.mentoring_text(p_data,'expertise',300),public.mentoring_text(p_data,'experience'),
      public.mentoring_url(public.mentoring_text(p_data,'evidence_url',2000)),public.mentoring_text(p_data,'availability',500),(p_data->>'capacity')::int)
  on conflict(user_id) do update set expertise=excluded.expertise,experience=excluded.experience,evidence_url=excluded.evidence_url,
    availability=excluded.availability,capacity=excluded.capacity,status='pending',identity_checked=false,expertise_checked=false,review_note='',updated_at=now(); obj:=u;
 elsif p_action='mentor_review' then
  if not admin then raise exception 'Hanya pengelola dapat meninjau mentor.' using errcode='42501'; end if;
  select * into mentor from public.mentoring_mentors where user_id=p_id for update;
  if not found or mentor.status<>'pending' then raise exception 'Pendaftaran tidak menunggu peninjauan.'; end if;
  choice:=p_data->>'decision';note:=public.mentoring_text(p_data,'note');
  if choice='pass' then
    update public.mentoring_mentors set identity_checked=true,expertise_checked=mentor.identity_checked,
      status=case when mentor.identity_checked and mentor.expertise_checked then 'approved' else 'pending' end,review_note=note,updated_at=now() where user_id=p_id;
  elsif choice in ('revision','rejected') then update public.mentoring_mentors set status=choice,identity_checked=false,expertise_checked=false,review_note=note,updated_at=now() where user_id=p_id;
  else raise exception 'Keputusan tidak valid.'; end if;
 elsif p_action='program_save' then
  if not exists(select 1 from public.mentoring_mentors where user_id=u and status='approved') then raise exception 'Program hanya dapat dibuat mentor yang disetujui.' using errcode='42501'; end if;
  if p_id is not null then select * into prog from public.mentoring_programs where id=p_id for update;
    if not found or prog.mentor_id<>u or prog.status not in ('pending','revision') then raise exception 'Program ini tidak dapat diubah.' using errcode='42501'; end if; end if;
  if jsonb_typeof(p_data->'sessions')<>'array' or jsonb_array_length(p_data->'sessions') not between 2 and 3 then raise exception 'Siapkan dua atau tiga webinar.'; end if;
  if (p_data->>'deadline')::timestamptz<=now() then raise exception 'Tenggat pendaftaran harus di masa depan.'; end if;
  prev_time:=null;
  for item in select * from jsonb_array_elements(p_data->'sessions') loop
    ts:=(item->>'starts_at')::timestamptz;
    if ts is null or ts<=(p_data->>'deadline')::timestamptz or (prev_time is not null and ts<=prev_time) then raise exception 'Webinar harus berurutan dan sesudah tenggat pendaftaran.'; end if;
    if prev_time is null then first_time:=ts; end if;prev_time:=ts;last_time:=ts;
    perform public.mentoring_text(item,'title',200);perform public.mentoring_url(item->>'meeting_url');
    if (item->>'qa_minutes')::int<10 or (item->>'qa_minutes')::int>=(item->>'minutes')::int then raise exception 'Durasi Q&A tidak valid.'; end if;
  end loop;
  if last_time>first_time+((p_data->>'weeks')::int*7)*interval '1 day' then raise exception 'Jadwal di luar durasi program.'; end if;
  obj:=coalesce(p_id,gen_random_uuid());
  insert into public.mentoring_programs(id,mentor_id,title,audience,skill,problem,scope,deliverable,rubric,capacity,deadline,weeks)
    values(obj,u,public.mentoring_text(p_data,'title',200),public.mentoring_text(p_data,'audience',1000),public.mentoring_text(p_data,'skill',200),
      public.mentoring_text(p_data,'problem'),public.mentoring_text(p_data,'scope'),public.mentoring_text(p_data,'deliverable'),public.mentoring_text(p_data,'rubric'),
      (p_data->>'capacity')::int,(p_data->>'deadline')::timestamptz,(p_data->>'weeks')::int)
  on conflict(id) do update set title=excluded.title,audience=excluded.audience,skill=excluded.skill,problem=excluded.problem,
    scope=excluded.scope,deliverable=excluded.deliverable,rubric=excluded.rubric,capacity=excluded.capacity,deadline=excluded.deadline,weeks=excluded.weeks,status='pending',review_note='';
  delete from public.mentoring_sessions where program_id=obj;
  for item in select * from jsonb_array_elements(p_data->'sessions') loop
    insert into public.mentoring_sessions(program_id,title,starts_at,minutes,qa_minutes,meeting_url)
    values(obj,public.mentoring_text(item,'title',200),(item->>'starts_at')::timestamptz,(item->>'minutes')::int,(item->>'qa_minutes')::int,public.mentoring_url(item->>'meeting_url'));
  end loop;
 elsif p_action in ('program_review','program_close','enroll') then
  select * into prog from public.mentoring_programs where id=p_id for update;
  if not found then raise exception 'Program tidak ditemukan.'; end if;
  if p_action='program_review' then
    if not admin or prog.status not in ('pending','revision') then raise exception 'Program tidak dapat ditinjau.' using errcode='42501'; end if;
    choice:=p_data->>'decision'; if choice not in ('published','revision') then raise exception 'Keputusan tidak valid.'; end if;
    if choice='published' and (prog.deadline<=now() or not exists(select 1 from public.mentoring_mentors where user_id=prog.mentor_id and status='approved')) then raise exception 'Mentor atau tenggat program belum valid.'; end if;
    update public.mentoring_programs set status=choice,review_note=public.mentoring_text(p_data,'note') where id=p_id;
  elsif p_action='program_close' then
    if (not admin and prog.mentor_id<>u) or prog.status<>'published' then raise exception 'Program tidak dapat ditutup.' using errcode='42501'; end if;
    update public.mentoring_programs set status='closed' where id=p_id;
  else
    if not exists(select 1 from public.talent_pool where user_id=u) then raise exception 'Lengkapi profil Talent Pool terlebih dahulu.'; end if;
    if prog.mentor_id=u then raise exception 'Mentor tidak dapat mendaftar ke program sendiri.'; end if;
    select count(*) into n from public.mentoring_enrollments where program_id=p_id and status not in ('withdrawn','rejected');
    if prog.status<>'published' or prog.deadline<=now() or n>=prog.capacity then raise exception 'Pendaftaran sudah ditutup atau kuota penuh.'; end if;
    if exists(select 1 from public.mentoring_enrollments where program_id=p_id and participant_id=u) then raise exception 'Anda sudah memiliki pendaftaran untuk program ini.'; end if;
    insert into public.mentoring_enrollments(program_id,participant_id,goal) values(p_id,u,public.mentoring_text(p_data,'goal',1500)) returning id into obj;
  end if;
 elsif p_action in ('curate','commit','withdraw') then
  -- Consistent lock order: program first, then enrollment, also used by enrollment creation.
  select p.* into prog from public.mentoring_programs p join public.mentoring_enrollments e on e.program_id=p.id where e.id=p_id for update of p;
  select * into enr from public.mentoring_enrollments where id=p_id for update;
  if not found then raise exception 'Pendaftaran tidak ditemukan.'; end if;
  if p_action='withdraw' then
    if enr.participant_id<>u or enr.status not in ('applied','accepted','waitlisted') then raise exception 'Pendaftaran tidak dapat dibatalkan.' using errcode='42501'; end if;
    update public.mentoring_enrollments set status='withdrawn' where id=p_id;
  elsif p_action='curate' then
    if not admin or enr.status not in ('applied','waitlisted') then raise exception 'Hanya pengelola dapat mengkurasi pendaftaran yang menunggu.' using errcode='42501'; end if;
    select count(*) into n from public.mentoring_enrollments where program_id=prog.id and status not in ('withdrawn','rejected');
    if prog.status='published' and prog.deadline>now() and n<prog.capacity then raise exception 'Tutup pendaftaran sebelum kurasi.'; end if;
    choice:=p_data->>'decision';if choice not in ('accepted','rejected','waitlisted') then raise exception 'Keputusan tidak valid.'; end if;
    update public.mentoring_enrollments set status=choice,curation_note=public.mentoring_text(p_data,'note') where id=p_id;
  else
    if enr.status<>'accepted' or (u<>enr.participant_id and u<>prog.mentor_id) then raise exception 'Konfirmasi hanya dapat diberikan oleh mentor/peserta terkait.' using errcode='42501'; end if;
    hours:=(p_data->>'hours')::int;if hours is null or hours not between 1 and 40 then raise exception 'Alokasi waktu harus 1–40 jam per minggu.'; end if;
    note:=public.mentoring_text(p_data,'note',1500);
    if u=enr.participant_id then update public.mentoring_enrollments set participant_confirmed=true,participant_hours=hours,participant_note=note where id=p_id;
    else update public.mentoring_enrollments set mentor_confirmed=true,mentor_hours=hours,mentor_note=note where id=p_id; end if;
    select * into enr from public.mentoring_enrollments where id=p_id;
    if enr.mentor_confirmed and enr.participant_confirmed then
      update public.mentoring_enrollments set status='active' where id=p_id;
      insert into public.mentoring_projects(enrollment_id) values(p_id) returning * into proj;
      select min(starts_at),max(starts_at) into first_time,last_time from public.mentoring_sessions where program_id=prog.id;
      for n in 1..4 loop insert into public.mentoring_milestones(project_id,position,title,due_at)
        values(proj.id,n,labels[n],first_time+(last_time-first_time)*(n::double precision/4)); end loop;
    end if;
  end if;
 elsif p_action in ('submit','review_submission') then
  select p.* into proj from public.mentoring_projects p join public.mentoring_milestones m on m.project_id=p.id where m.id=p_id for update of p;
  select * into mile from public.mentoring_milestones where id=p_id for update;
  if not found then raise exception 'Milestone tidak ditemukan.'; end if;
  select * into enr from public.mentoring_enrollments where id=proj.enrollment_id;
  select * into prog from public.mentoring_programs where id=enr.program_id;
  if enr.status<>'active' then raise exception 'Pendampingan tidak aktif.'; end if;
  if p_action='submit' then
    if enr.participant_id<>u then raise exception 'Hanya peserta proyek dapat mengirim hasil.' using errcode='42501'; end if;
    if mile.status not in ('pending','revision') or exists(select 1 from public.mentoring_milestones where project_id=proj.id and position<mile.position and status<>'accepted') then raise exception 'Selesaikan tahap sebelumnya atau tunggu peninjauan.'; end if;
    paths:=coalesce(p_data->>'file_path','');if paths<>'' and split_part(paths,'/',1)<>u::text then raise exception 'Berkas bukan milik Anda.' using errcode='42501'; end if;
    select coalesce(max(version),0)+1 into n from public.mentoring_submissions where milestone_id=p_id;
    insert into public.mentoring_submissions(milestone_id,version,result,reflection,url,file_path,author_id)
      values(p_id,n,public.mentoring_text(p_data,'result',6000),public.mentoring_text(p_data,'reflection',3000),public.mentoring_url(p_data->>'url'),paths,u);
    update public.mentoring_milestones set status='submitted' where id=p_id;
  else
    if prog.mentor_id<>u then raise exception 'Hanya mentor program dapat menerima hasil.' using errcode='42501'; end if;
    if mile.status<>'submitted' then raise exception 'Hasil belum menunggu peninjauan.'; end if;
    choice:=p_data->>'decision';if choice not in ('revision','accepted') then raise exception 'Keputusan tidak valid.'; end if;
    select * into sub from public.mentoring_submissions where milestone_id=p_id order by version desc limit 1;
    insert into public.mentoring_reviews(submission_id,reviewer_id,decision,note,rubric)
      values(sub.id,u,choice,public.mentoring_text(p_data,'note',3000),public.mentoring_text(p_data,'rubric',2000));
    update public.mentoring_milestones set status=choice where id=p_id;
    if not exists(select 1 from public.mentoring_milestones where project_id=proj.id and status<>'accepted') then
      update public.mentoring_projects set status='completed' where id=proj.id;
      insert into public.mentoring_evidence(owner_id,project_id,title,skill,description,url,file_path)
        values(enr.participant_id,proj.id,prog.title,prog.skill,prog.deliverable||E'\n'||sub.result,sub.url,sub.file_path) on conflict(project_id) do nothing;
    end if;
  end if;
 elsif p_action in ('evidence_save','evidence_review') then
  if p_action='evidence_review' then
    if not admin then raise exception 'Hanya pengelola dapat memeriksa bukti.' using errcode='42501'; end if;
    choice:=p_data->>'decision';if choice not in ('revision','reviewed') then raise exception 'Keputusan tidak valid.'; end if;
    update public.mentoring_evidence set status=choice,review_note=public.mentoring_text(p_data,'note'),reviewer_id=u where id=p_id and status in ('pending','revision');
    if not found then raise exception 'Bukti tidak menunggu pemeriksaan.'; end if;
  else
    if p_id is not null then perform 1 from public.mentoring_evidence where id=p_id and owner_id=u for update;
      if not found then raise exception 'Bukti bukan milik Anda.' using errcode='42501'; end if;end if;
    paths:=coalesce(p_data->>'file_path','');if paths<>'' and split_part(paths,'/',1)<>u::text then raise exception 'Berkas bukan milik Anda.' using errcode='42501'; end if;
    obj:=coalesce(p_id,gen_random_uuid());
    insert into public.mentoring_evidence(id,owner_id,title,skill,description,url,file_path)
      values(obj,u,public.mentoring_text(p_data,'title',200),public.mentoring_text(p_data,'skill',200),public.mentoring_text(p_data,'description',6000),public.mentoring_url(p_data->>'url'),paths)
    on conflict(id) do update set title=excluded.title,skill=excluded.skill,description=excluded.description,url=excluded.url,file_path=excluded.file_path,status='pending',review_note='',reviewer_id=null,updated_at=now();
  end if;
 elsif p_action in ('question','answer','evaluation','attendance','appreciation') then
  if p_action='answer' then select p.* into proj from public.mentoring_projects p join public.mentoring_questions q on q.project_id=p.id where q.id=p_id;
  else select * into proj from public.mentoring_projects where id=p_id;end if;
  if proj.id is null then raise exception 'Proyek tidak ditemukan.'; end if;
  select * into enr from public.mentoring_enrollments where id=proj.enrollment_id;
  select * into prog from public.mentoring_programs where id=enr.program_id;
  if not admin and u<>enr.participant_id and u<>prog.mentor_id then raise exception 'Anda tidak memiliki akses proyek ini.' using errcode='42501'; end if;
  if p_action='question' then
    if u<>enr.participant_id then raise exception 'Pertanyaan dikirim oleh peserta proyek.' using errcode='42501'; end if;
    insert into public.mentoring_questions(project_id,author_id,question) values(proj.id,u,public.mentoring_text(p_data,'question',2000)) returning id into obj;
  elsif p_action='answer' then
    if u<>prog.mentor_id then raise exception 'Jawaban dikirim oleh mentor program.' using errcode='42501'; end if;
    update public.mentoring_questions set answer=public.mentoring_text(p_data,'answer',3000),answered_by=u where id=p_id;
  elsif p_action='evaluation' then
    if u not in (enr.participant_id,prog.mentor_id) then raise exception 'Evaluasi harus diberikan oleh peserta atau mentor.' using errcode='42501'; end if;
    if proj.status<>'completed' then raise exception 'Selesaikan proyek sebelum evaluasi akhir.'; end if;
    insert into public.mentoring_evaluations(enrollment_id,author_id,rating,reflection)
      values(enr.id,u,(p_data->>'rating')::int,public.mentoring_text(p_data,'reflection',3000))
      on conflict(enrollment_id,author_id) do update set rating=excluded.rating,reflection=excluded.reflection,created_at=now();
  elsif p_action='attendance' then
    if not admin and u<>prog.mentor_id then raise exception 'Kehadiran dicatat mentor atau pengelola.' using errcode='42501'; end if;
    if not exists(select 1 from public.mentoring_sessions where id=(p_data->>'session_id')::uuid and program_id=prog.id and starts_at<=now()) then raise exception 'Sesi belum dimulai atau tidak sesuai program.'; end if;
    insert into public.mentoring_attendance(session_id,enrollment_id,present,note,recorded_by)
      values((p_data->>'session_id')::uuid,enr.id,(p_data->>'present')::boolean,left(coalesce(p_data->>'note',''),1000),u)
      on conflict(session_id,enrollment_id) do update set present=excluded.present,note=excluded.note,recorded_by=u;
  else
    if not admin then raise exception 'Hanya pengelola dapat menerbitkan ringkasan penyelesaian.' using errcode='42501'; end if;
    perform 1 from public.mentoring_projects where id=proj.id for update;
    if proj.status<>'completed' or not enr.mentor_confirmed or not enr.participant_confirmed then raise exception 'Proyek dan komitmen belum lengkap.'; end if;
    select count(*) into n from public.mentoring_evaluations where enrollment_id=enr.id and author_id in (enr.participant_id,prog.mentor_id);
    if n<>2 then raise exception 'Evaluasi mentor dan peserta wajib lengkap.'; end if;
    if exists(select 1 from (select id from public.mentoring_sessions where program_id=prog.id order by starts_at limit 1) s where not exists(select 1 from public.mentoring_attendance a where a.session_id=s.id and a.enrollment_id=enr.id and a.present))
      or exists(select 1 from (select id from public.mentoring_sessions where program_id=prog.id order by starts_at desc limit 1) s where not exists(select 1 from public.mentoring_attendance a where a.session_id=s.id and a.enrollment_id=enr.id and a.present))
      then raise exception 'Kehadiran pada sesi pertama dan terakhir wajib tercatat.'; end if;
    insert into public.mentoring_appreciations(project_id,issued_by,note,mentor_name,participant_name,program_title)
      values(proj.id,u,public.mentoring_text(p_data,'note',3000),(select nama from public.talent_pool where user_id=prog.mentor_id),(select nama from public.talent_pool where user_id=enr.participant_id),prog.title);
    update public.mentoring_enrollments set status='completed' where id=enr.id;
  end if;
 elsif p_action in ('task_save','task_delete') then
  if p_id is not null then perform 1 from public.mentoring_tasks where id=p_id and owner_id=u for update;
    if not found then raise exception 'Rencana bukan milik Anda.' using errcode='42501'; end if;end if;
  if p_action='task_delete' then delete from public.mentoring_tasks where id=p_id and owner_id=u;
  else obj:=coalesce(p_id,gen_random_uuid());insert into public.mentoring_tasks(id,owner_id,title,done)
    values(obj,u,public.mentoring_text(p_data,'title',300),coalesce((p_data->>'done')::boolean,false))
    on conflict(id) do update set title=excluded.title,done=excluded.done;end if;
 else raise exception 'Tindakan tidak dikenal.';end if;
 insert into public.mentoring_audit(actor_id,action,object_id,details) values(u,p_action,obj,
   case when p_action in ('mentor_review','program_review','curate','review_submission','evidence_review','appreciation')
   then jsonb_build_object('decision',p_data->>'decision','note',p_data->>'note') else '{}'::jsonb end);
 return jsonb_build_object('success',true,'id',obj);
end $$;

-- Private attachments: owner, assigned mentor for a submitted project, or administrator.
create or replace function public.mentoring_can_read_file(file_name text) returns boolean language sql stable security definer set search_path='' as $$
select auth.uid() is not null and exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) and (
  split_part(file_name,'/',1)=auth.uid()::text or public.mentoring_is_admin() or exists(
    select 1 from public.mentoring_submissions s join public.mentoring_milestones m on m.id=s.milestone_id
    join public.mentoring_projects pr on pr.id=m.project_id join public.mentoring_enrollments e on e.id=pr.enrollment_id
    join public.mentoring_programs p on p.id=e.program_id where s.file_path=file_name and p.mentor_id=auth.uid()
  )
);
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('mentoring-files','mentoring-files',false,2097152,array['application/pdf','image/png','image/jpeg','image/webp']),
      ('talent-media','talent-media',true,5242880,array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists mentoring_file_insert on storage.objects;
create policy mentoring_file_insert on storage.objects for insert to authenticated with check(
 bucket_id in ('mentoring-files','talent-media') and (storage.foldername(name))[1]=(select auth.uid())::text
 and (select public.mentoring_actor()) is not null
);
drop policy if exists mentoring_file_select on storage.objects;
create policy mentoring_file_select on storage.objects for select to authenticated using(bucket_id='mentoring-files' and public.mentoring_can_read_file(name));
-- Restrictive policies prevent a pre-existing broad storage policy from exposing these new buckets.
drop policy if exists mentoring_storage_guard_select on storage.objects;
create policy mentoring_storage_guard_select on storage.objects as restrictive for select to anon,authenticated
 using(bucket_id<>'mentoring-files' or (auth.uid() is not null and public.mentoring_can_read_file(name)));
drop policy if exists mentoring_storage_guard_insert on storage.objects;
create policy mentoring_storage_guard_insert on storage.objects as restrictive for insert to anon,authenticated
 with check(bucket_id not in ('mentoring-files','talent-media') or (auth.uid() is not null and (storage.foldername(name))[1]=auth.uid()::text));
drop policy if exists mentoring_storage_guard_update on storage.objects;
create policy mentoring_storage_guard_update on storage.objects as restrictive for update to anon,authenticated
 using(bucket_id not in ('mentoring-files','talent-media')) with check(bucket_id not in ('mentoring-files','talent-media'));
drop policy if exists mentoring_storage_guard_delete on storage.objects;
create policy mentoring_storage_guard_delete on storage.objects as restrictive for delete to anon,authenticated
 using(bucket_id not in ('mentoring-files','talent-media'));

revoke all on function public.mentoring_actor(),public.mentoring_is_admin(),public.mentoring_text(jsonb,text,integer),public.mentoring_url(text),
 public.mentoring_claim_profile(),public.mentoring_state(),public.mentoring_action(text,uuid,jsonb),public.mentoring_can_read_file(text) from public,anon,authenticated;
grant execute on function public.mentoring_state(),public.mentoring_action(text,uuid,jsonb),public.mentoring_actor(),public.mentoring_can_read_file(text) to authenticated;
-- The anon role needs the file predicate for restrictive policies; it always returns false without an authenticated identity.
grant execute on function public.mentoring_can_read_file(text) to anon;
notify pgrst,'reload schema';
commit;
