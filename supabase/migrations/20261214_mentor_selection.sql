-- Direct mentor selection. Apply after the mentoring and visitor migrations.
begin;
alter table public.mentoring_mentors add column if not exists specialties text[] not null default '{}';
alter table public.mentoring_mentors add column if not exists registration_source text not null default 'self' check(registration_source in ('self','admin'));
alter table public.mentoring_mentors add column if not exists registered_by uuid references auth.users(id);

create table if not exists public.mentoring_requests (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.mentoring_mentors(user_id),
  participant_id uuid not null references auth.users(id),
  interest text not null, goal text not null, availability text not null,
  status text not null default 'pending' check(status in ('pending','accepted','rejected','withdrawn','completed')),
  review_note text not null default '', schedule_note text not null default '', meeting_url text not null default '',
  reviewed_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(mentor_id<>participant_id)
);
create unique index if not exists mentoring_request_active_pair on public.mentoring_requests(mentor_id,participant_id) where status in ('pending','accepted');
create index if not exists mentoring_request_participant on public.mentoring_requests(participant_id);
alter table public.mentoring_requests enable row level security;
revoke all on public.mentoring_requests from public,anon,authenticated;
do $$ declare definition text; begin
  definition:=pg_get_functiondef('public.mentoring_state()'::regprocedure);
  if position('to_jsonb(m)-''evidence_url''-''review_note''-' in definition)=0 then
    execute replace(definition,'to_jsonb(m)-''evidence_url''-''review_note''','to_jsonb(m)-''evidence_url''-''review_note''-''registered_by''');
  end if;
end $$;

create or replace function public.mentoring_occupied(p_mentor uuid) returns integer
language sql stable security definer set search_path='' as $$
select ((select count(*) from public.mentoring_requests where mentor_id=p_mentor and status='accepted')
  +(select count(*) from public.mentoring_enrollments e join public.mentoring_programs p on p.id=e.program_id
    where p.mentor_id=p_mentor and e.status in ('accepted','active')))::integer;
$$;

create or replace function public.mentoring_enrollment_capacity_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; capacity_limit integer; begin
  if new.status not in ('accepted','active') then return new; end if;
  if tg_op='UPDATE' and old.status in ('accepted','active') then return new; end if;
  select mentor_id into target from public.mentoring_programs where id=new.program_id;
  select capacity into capacity_limit from public.mentoring_mentors where user_id=target for update;
  if public.mentoring_occupied(target)>=capacity_limit then raise exception 'Kapasitas pendampingan mentor sudah penuh.'; end if;
  return new;
end $$;
drop trigger if exists mentoring_enrollment_capacity on public.mentoring_enrollments;
create trigger mentoring_enrollment_capacity before insert or update of status on public.mentoring_enrollments
for each row execute function public.mentoring_enrollment_capacity_guard();

create or replace function public.mentoring_specialties(p_data jsonb) returns text[]
language plpgsql immutable set search_path='' as $$
declare result text[]; item jsonb; begin
  if jsonb_typeof(p_data->'specialties') is distinct from 'array' then raise exception 'Pilih bidang pendampingan mentor.'; end if;
  if jsonb_array_length(p_data->'specialties') not between 1 and 8 then raise exception 'Pilih satu sampai delapan bidang pendampingan.'; end if;
  for item in select * from jsonb_array_elements(p_data->'specialties') loop
    if jsonb_typeof(item)<>'string' or length(trim(item#>>'{}')) not between 1 and 100 then raise exception 'Bidang pendampingan tidak valid.'; end if;
  end loop;
  select array_agg(distinct trim(value)) into result from jsonb_array_elements_text(p_data->'specialties');
  return result;
end $$;

create or replace function public.mentoring_match_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); begin
  return jsonb_build_object('matchingAvailable',true,
    'mentorAvailability',coalesce((select jsonb_agg(jsonb_build_object('mentor_id',m.user_id,'occupied',public.mentoring_occupied(m.user_id)))
      from public.mentoring_mentors m where admin or m.user_id=u or m.status='approved'),'[]'::jsonb),
    'mentorRequests',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('mentor_name',mt.nama,'participant_name',pt.nama) order by r.created_at desc)
      from public.mentoring_requests r left join public.talent_pool mt on mt.user_id=r.mentor_id
      left join public.talent_pool pt on pt.user_id=r.participant_id where admin or r.mentor_id=u or r.participant_id=u),'[]'::jsonb));
end $$;

create or replace function public.mentoring_match_action(p_action text,p_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); mentor public.mentoring_mentors%rowtype;
  request public.mentoring_requests%rowtype; target uuid; obj uuid:=p_id; decision text; note text; fields text[]; result jsonb; begin
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>100000 then raise exception 'Payload tidak valid.'; end if;
  if p_action in ('mentor_apply','mentor_register') then
    fields:=public.mentoring_specialties(p_data);
    if p_action='mentor_apply' then
      result:=public.mentoring_action(p_action,p_id,p_data);
      update public.mentoring_mentors set specialties=fields where user_id=u;
      return result;
    end if;
    if not admin then raise exception 'Hanya pengelola dapat mendaftarkan mentor lain.' using errcode='42501'; end if;
    if p_id is null or not exists(select 1 from public.talent_pool where user_id=p_id) then raise exception 'Pilih profil Talent Pool yang sudah memiliki sesi.'; end if;
    select * into mentor from public.mentoring_mentors where user_id=p_id for update;
    if found and mentor.status='approved' then raise exception 'Profil ini sudah menjadi mentor aktif.'; end if;
    if coalesce((p_data->>'consent')::boolean,false) is not true then raise exception 'Pastikan mentor menyetujui pendaftaran ini.'; end if;
    insert into public.mentoring_mentors(user_id,expertise,experience,evidence_url,availability,capacity,specialties,registration_source,registered_by)
      values(p_id,public.mentoring_text(p_data,'expertise',300),public.mentoring_text(p_data,'experience'),
        public.mentoring_url(public.mentoring_text(p_data,'evidence_url',2000)),public.mentoring_text(p_data,'availability',500),
        (p_data->>'capacity')::integer,fields,'admin',u)
    on conflict(user_id) do update set expertise=excluded.expertise,experience=excluded.experience,evidence_url=excluded.evidence_url,
      availability=excluded.availability,capacity=excluded.capacity,specialties=excluded.specialties,registration_source='admin',registered_by=u,
      status='pending',identity_checked=false,expertise_checked=false,review_note='',updated_at=now();
  elsif p_action='mentor_request' then
    if p_id=u then raise exception 'Tidak dapat memilih diri sendiri sebagai mentor.'; end if;
    perform public.mentoring_claim_profile();
    if not exists(select 1 from public.talent_pool where user_id=u) then raise exception 'Lengkapi profil Talent Pool terlebih dahulu.'; end if;
    select * into mentor from public.mentoring_mentors where user_id=p_id for update;
    if not found or mentor.status<>'approved' then raise exception 'Mentor belum aktif.'; end if;
    if public.mentoring_occupied(p_id)>=mentor.capacity then raise exception 'Kapasitas mentor sedang penuh. Pilih mentor lain.'; end if;
    if exists(select 1 from public.mentoring_requests where mentor_id=p_id and participant_id=u and status in ('pending','accepted')) then
      raise exception 'Anda sudah memiliki pengajuan atau pendampingan aktif dengan mentor ini.'; end if;
    insert into public.mentoring_requests(mentor_id,participant_id,interest,goal,availability)
      values(p_id,u,public.mentoring_text(p_data,'interest',150),public.mentoring_text(p_data,'goal',2000),public.mentoring_text(p_data,'availability',500)) returning id into obj;
  elsif p_action in ('request_review','request_withdraw','request_complete') then
    select mentor_id into target from public.mentoring_requests where id=p_id;
    if not found then raise exception 'Pengajuan tidak ditemukan.'; end if;
    -- All request mutations lock mentor first, so acceptance cannot overbook capacity.
    select * into mentor from public.mentoring_mentors where user_id=target for update;
    select * into request from public.mentoring_requests where id=p_id for update;
    if p_action='request_withdraw' then
      if request.participant_id<>u then raise exception 'Hanya mentee dapat membatalkan pengajuannya.' using errcode='42501'; end if;
      if request.status not in ('pending','accepted') then raise exception 'Pengajuan ini sudah ditutup.'; end if;
      update public.mentoring_requests set status='withdrawn',updated_at=now() where id=p_id;
    else
      if not admin and request.mentor_id<>u then raise exception 'Hanya mentor yang dipilih atau pengelola dapat meninjau.' using errcode='42501'; end if;
      note:=public.mentoring_text(p_data,'note',2000);
      if p_action='request_complete' then
        if request.status<>'accepted' then raise exception 'Pendampingan belum aktif.'; end if;
        update public.mentoring_requests set status='completed',review_note=note,reviewed_by=u,updated_at=now() where id=p_id;
      else
        if request.status<>'pending' then raise exception 'Pengajuan sudah ditinjau.'; end if;
        decision:=p_data->>'decision';
        if decision not in ('accepted','rejected') or decision is null then raise exception 'Keputusan tidak valid.'; end if;
        if decision='accepted' and (mentor.status<>'approved' or public.mentoring_occupied(request.mentor_id)>=mentor.capacity) then
          raise exception 'Mentor tidak aktif atau kapasitas pendampingan sudah penuh.'; end if;
        update public.mentoring_requests set status=decision,review_note=note,reviewed_by=u,
          schedule_note=case when decision='accepted' then public.mentoring_text(p_data,'schedule_note',1000) else '' end,
          meeting_url=case when decision='accepted' then public.mentoring_url(p_data->>'meeting_url') else '' end,updated_at=now() where id=p_id;
      end if;
    end if;
  else raise exception 'Tindakan pemilihan mentor tidak dikenal.'; end if;
  insert into public.mentoring_audit(actor_id,action,object_id,details)
    values(u,p_action,obj,jsonb_strip_nulls(jsonb_build_object('decision',p_data->>'decision','note',p_data->>'note')));
  return jsonb_build_object('ok',true,'id',obj);
end $$;

revoke all on function public.mentoring_occupied(uuid),public.mentoring_enrollment_capacity_guard(),public.mentoring_specialties(jsonb),public.mentoring_match_state(),public.mentoring_match_action(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mentoring_match_state(),public.mentoring_match_action(text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
