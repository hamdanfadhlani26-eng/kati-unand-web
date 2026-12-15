-- Apply after 20261214_session_followup.sql. Existing alumni_profiles is the expert catalog.
begin;
create table if not exists public.mentoring_expert_links (
  expert_id text primary key,
  mentor_id uuid not null unique references public.mentoring_mentors(user_id),
  linked_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.mentoring_expert_links enable row level security;
revoke all on public.mentoring_expert_links from public,anon,authenticated;
alter table public.mentoring_requests alter column mentor_id drop not null;
alter table public.mentoring_requests add column if not exists expert_id text;
alter table public.mentoring_requests add column if not exists expert_name text;
do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.mentoring_requests'::regclass and conname='mentoring_request_expert_target') then
    alter table public.mentoring_requests add constraint mentoring_request_expert_target
      check(mentor_id is not null or (expert_id is not null and expert_name is not null and status in ('pending','rejected','withdrawn')));
  end if;
end $$;
create unique index if not exists mentoring_request_active_expert on public.mentoring_requests(expert_id,participant_id) where status in ('pending','accepted');

create or replace function public.mentoring_expert_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); begin
  return jsonb_build_object('expertDirectoryAvailable',true,'expertProfiles',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',a.id::text,'nama',a.nama,'jabatan',a.jabatan,'tempat_kerja',a.tempat_kerja,
      'deskripsi',a.deskripsi,'foto_url',a.foto_url,'linkedin_url',a.linkedin_url,
      'industri',a.industri,'kategori',a.kategori,'kota',a.kota,'angkatan',a.angkatan,
      'mentor_id',l.mentor_id,'mentor_active',coalesce(m.status='approved',false)) order by a.nama)
    from public.alumni_profiles a left join public.mentoring_expert_links l on l.expert_id=a.id::text
    left join public.mentoring_mentors m on m.user_id=l.mentor_id),'[]'::jsonb));
end $$;

create or replace function public.mentoring_match_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); begin
  return jsonb_build_object('matchingAvailable',true,
    'mentorAvailability',coalesce((select jsonb_agg(jsonb_build_object('mentor_id',m.user_id,'occupied',public.mentoring_occupied(m.user_id)))
      from public.mentoring_mentors m where admin or m.user_id=u or m.status='approved'),'[]'::jsonb),
    'mentorRequests',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('mentor_name',coalesce(r.expert_name,mt.nama),'participant_name',pt.nama) order by r.created_at desc)
      from public.mentoring_requests r left join public.talent_pool mt on mt.user_id=r.mentor_id
      left join public.talent_pool pt on pt.user_id=r.participant_id where admin or r.mentor_id=u or r.participant_id=u),'[]'::jsonb));
end $$;

create or replace function public.mentoring_expert_action(p_action text,p_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin();
  expert text; expert_label text; target uuid; mentor public.mentoring_mentors%rowtype; obj uuid;
begin
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>100000 then raise exception 'Payload tidak valid.'; end if;
  if p_action is null or p_action not in ('expert_request','expert_link') then raise exception 'Tindakan expert tidak dikenal.'; end if;
  if p_action='expert_link' and not admin then raise exception 'Hanya pengelola dapat menghubungkan expert.' using errcode='42501'; end if;
  expert:=public.mentoring_text(p_data,'expert_id',200);
  -- Serializes linking and new requests for the same expert, including unlinked profiles.
  perform pg_advisory_xact_lock(hashtextextended('mentoring-expert:'||expert,0));
  select nama into expert_label from public.alumni_profiles where id::text=expert for share;
  if not found then raise exception 'Profil expert tidak tersedia di direktori.'; end if;
  select mentor_id into target from public.mentoring_expert_links where expert_id=expert;
  if p_action='expert_link' then
    if coalesce((p_data->>'consent')::boolean,false) is not true then raise exception 'Konfirmasi identitas dan kesediaan expert terlebih dahulu.'; end if;
    if target is not null then raise exception 'Expert ini sudah terhubung. Hubungan akun tidak dapat ditimpa.'; end if;
    select * into mentor from public.mentoring_mentors where user_id=p_id for update;
    if not found or mentor.status<>'approved' then raise exception 'Pilih akun mentor yang sudah disetujui.'; end if;
    if exists(select 1 from public.mentoring_expert_links where mentor_id=p_id) then raise exception 'Akun mentor sudah terhubung ke expert lain.'; end if;
    if exists(select 1 from public.mentoring_requests where expert_id=expert and participant_id=p_id and status='pending') then
      raise exception 'Akun mentor memiliki pengajuan ke profil ini. Batalkan pengajuan tersebut terlebih dahulu.'; end if;
    if exists(select 1 from public.mentoring_requests r join public.mentoring_requests other
      on other.mentor_id=p_id and other.participant_id=r.participant_id and other.status in ('pending','accepted')
      where r.expert_id=expert and r.status='pending') then
      raise exception 'Ada pengajuan ganda ke akun mentor ini. Selesaikan atau batalkan pengajuan lama terlebih dahulu.'; end if;
    insert into public.mentoring_expert_links(expert_id,mentor_id,linked_by) values(expert,p_id,u);
    update public.mentoring_requests set mentor_id=p_id,updated_at=now() where expert_id=expert and status='pending' and mentor_id is null;
    obj:=p_id;
  else
    perform public.mentoring_claim_profile();
    if not exists(select 1 from public.talent_pool where user_id=u) then raise exception 'Lengkapi profil Talent Pool terlebih dahulu.'; end if;
    if target=u then raise exception 'Tidak dapat memilih diri sendiri sebagai mentor.'; end if;
    if target is not null then
      select * into mentor from public.mentoring_mentors where user_id=target for update;
      if not found or mentor.status<>'approved' then raise exception 'Mentor sedang tidak menerima pengajuan.'; end if;
      if public.mentoring_occupied(target)>=mentor.capacity then raise exception 'Kapasitas mentor sedang penuh. Pilih mentor lain.'; end if;
    end if;
    if exists(select 1 from public.mentoring_requests where participant_id=u and status in ('pending','accepted') and (expert_id=expert or mentor_id=target)) then
      raise exception 'Anda sudah memiliki pengajuan atau pendampingan aktif dengan mentor ini.'; end if;
    insert into public.mentoring_requests(expert_id,expert_name,mentor_id,participant_id,interest,goal,availability)
      values(expert,expert_label,target,u,public.mentoring_text(p_data,'interest',150),public.mentoring_text(p_data,'goal',2000),public.mentoring_text(p_data,'availability',500)) returning id into obj;
  end if;
  insert into public.mentoring_audit(actor_id,action,object_id,details) values(u,p_action,obj,jsonb_build_object('expert_id',expert));
  return jsonb_build_object('ok',true,'id',obj);
end $$;

-- Retain the existing review/scheduling behavior, adding null-safe ownership and link-race guards.
do $$ declare definition text; before_sql text; after_sql text; begin
  definition:=pg_get_functiondef('public.mentoring_match_action(text,uuid,jsonb)'::regprocedure);
  if position('EXPERT_DIRECTORY_V1' in definition)=0 then
    before_sql:='if not admin and request.mentor_id<>u then';
    if position(before_sql in definition)=0 then raise exception 'Versi pemilihan mentor tidak dikenali.'; end if;
    definition:=replace(definition,before_sql,'if not admin and request.mentor_id is distinct from u then');
    before_sql:='if p_action=''request_withdraw'' then';
    after_sql:=$patch$-- EXPERT_DIRECTORY_V1
    if target is distinct from request.mentor_id then raise exception 'Akun mentor baru dihubungkan. Muat ulang lalu coba lagi.'; end if;
    if p_action='request_withdraw' then$patch$;
    if position(before_sql in definition)=0 then raise exception 'Versi pengajuan tidak dikenali.'; end if;
    definition:=replace(definition,before_sql,after_sql);
    before_sql:='if decision=''accepted'' and (mentor.status';
    after_sql:=$patch$if decision='accepted' and request.mentor_id is null then raise exception 'Hubungkan expert ke akun mentor aktif sebelum menerima pendampingan.'; end if;
        if decision='accepted' and (mentor.status$patch$;
    if position(before_sql in definition)=0 then raise exception 'Versi persetujuan tidak dikenali.'; end if;
    definition:=replace(definition,before_sql,after_sql);
    before_sql:='elsif p_action=''mentor_request'' then';
    after_sql:=$patch$elsif p_action='mentor_request' then
    if not exists(select 1 from public.mentoring_expert_links l join public.alumni_profiles a on a.id::text=l.expert_id where l.mentor_id=p_id) then
      raise exception 'Pilih mentor dari Profile Expert/Mentor.'; end if;$patch$;
    if position(before_sql in definition)=0 then raise exception 'Versi pemilihan tidak dikenali.'; end if;
    definition:=replace(definition,before_sql,after_sql);
    execute definition;
  end if;
  definition:=pg_get_functiondef('public.mentoring_dashboard_action(text,uuid,jsonb)'::regprocedure);
  execute replace(definition,'req.mentor_id<>u','req.mentor_id is distinct from u');
end $$;
revoke all on function public.mentoring_expert_state(),public.mentoring_expert_action(text,uuid,jsonb),public.mentoring_match_state() from public,anon,authenticated;
grant execute on function public.mentoring_expert_state(),public.mentoring_expert_action(text,uuid,jsonb),public.mentoring_match_state() to authenticated;
notify pgrst,'reload schema';
commit;
