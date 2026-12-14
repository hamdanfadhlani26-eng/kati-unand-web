-- Simple mentor dashboard. Apply after 20261214_mentor_selection.sql.
begin;
create table if not exists public.mentoring_meetings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.mentoring_requests(id),
  starts_at timestamptz not null,
  meeting_url text not null default '',
  status text not null default 'scheduled' check(status in ('scheduled','completed','cancelled')),
  note text not null default '', completed_at timestamptz, completed_by uuid references auth.users(id),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(status<>'completed' or (completed_at is not null and completed_by is not null and length(trim(note))>0))
);
create unique index if not exists mentoring_meeting_slot on public.mentoring_meetings(request_id,starts_at) where status<>'cancelled';
create index if not exists mentoring_meeting_request on public.mentoring_meetings(request_id);
alter table public.mentoring_meetings enable row level security;
revoke all on public.mentoring_meetings from public,anon,authenticated;

-- Accept first, arrange individual meetings afterwards. Existing schedule notes remain intact.
do $$ declare definition text; before_sql text:='public.mentoring_text(p_data,''schedule_note'',1000)';
  after_sql text:='left(trim(coalesce(p_data->>''schedule_note'','''')),1000)'; begin
  definition:=pg_get_functiondef('public.mentoring_match_action(text,uuid,jsonb)'::regprocedure);
  if position(before_sql in definition)>0 then execute replace(definition,before_sql,after_sql);
  elsif position(after_sql in definition)=0 then raise exception 'Versi pengajuan mentor tidak dikenali; migrasi dibatalkan.'; end if;
end $$;

create or replace function public.mentoring_close_meetings() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('completed','withdrawn','rejected') and new.status is distinct from old.status then
    update public.mentoring_meetings set status='cancelled',updated_at=now() where request_id=new.id and status='scheduled';
  end if;
  return new;
end $$;
drop trigger if exists mentoring_request_close_meetings on public.mentoring_requests;
create trigger mentoring_request_close_meetings after update of status on public.mentoring_requests
for each row execute function public.mentoring_close_meetings();

create or replace function public.mentoring_dashboard_state() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); begin
  return jsonb_build_object('dashboardAvailable',true,
    'mentorKpis',jsonb_build_object(
      'active',(select count(*) from public.mentoring_requests where mentor_id=u and status='accepted'),
      'pending',(select count(*) from public.mentoring_requests where mentor_id=u and status='pending'),
      'completed',(select count(*) from public.mentoring_requests where mentor_id=u and status='completed'),
      'sessionsThisMonth',(select count(*) from public.mentoring_meetings s join public.mentoring_requests r on r.id=s.request_id
        where r.mentor_id=u and s.status='completed' and date_trunc('month',s.starts_at at time zone 'Asia/Jakarta')=date_trunc('month',now() at time zone 'Asia/Jakarta')),
      'month',to_char(now() at time zone 'Asia/Jakarta','YYYY-MM')),
    'mentorMeetings',coalesce((select jsonb_agg(to_jsonb(s) order by s.starts_at) from public.mentoring_meetings s
      join public.mentoring_requests r on r.id=s.request_id where admin or r.mentor_id=u or r.participant_id=u),'[]'::jsonb),
    'menteeProfiles',coalesce((select jsonb_agg(jsonb_build_object('user_id',t.user_id,'nama',t.nama,'angkatan',t.angkatan,
      'deskripsi_diri',t.deskripsi_diri,'bidang_minat',t.bidang_minat,'target_role',t.target_role,'career_stage',t.career_stage,
      'experience',t.experience,'portfolio',t.portfolio,'linkedin_url',t.linkedin_url,'cv_url',t.cv_url))
      from public.talent_pool t where exists(select 1 from public.mentoring_requests r where r.participant_id=t.user_id
        and r.status in ('pending','accepted','completed') and (r.mentor_id=u or admin))),'[]'::jsonb));
end $$;

create or replace function public.mentoring_dashboard_action(p_action text,p_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); target uuid;
  request public.mentoring_requests%rowtype; meeting public.mentoring_meetings%rowtype; stamp timestamptz; obj uuid:=p_id; session_note text; begin
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>10000 then raise exception 'Payload tidak valid.'; end if;
  if p_action not in ('meeting_save','meeting_complete','meeting_cancel') or p_action is null then raise exception 'Tindakan jadwal tidak dikenal.'; end if;
  if p_id is not null then
    select request_id into target from public.mentoring_meetings where id=p_id;
    if not found then raise exception 'Jadwal tidak ditemukan.'; end if;
  elsif p_action='meeting_save' then target:=(p_data->>'request_id')::uuid;
  else raise exception 'Pilih jadwal pertemuan.'; end if;
  select * into request from public.mentoring_requests where id=target for update;
  if not found then raise exception 'Pendampingan tidak ditemukan.'; end if;
  if request.mentor_id<>u and not admin then raise exception 'Hanya mentor terkait atau pengelola dapat mencatat sesi.' using errcode='42501'; end if;
  if request.status<>'accepted' then raise exception 'Pendampingan belum aktif atau sudah ditutup.'; end if;
  if p_id is not null then
    select * into meeting from public.mentoring_meetings where id=p_id for update;
    if meeting.status<>'scheduled' then raise exception 'Sesi sudah selesai atau dibatalkan.'; end if;
  end if;
  if p_action='meeting_save' then
    stamp:=(p_data->>'starts_at')::timestamptz;
    if stamp is null or not isfinite(stamp) then raise exception 'Isi tanggal dan jam pertemuan.'; end if;
    if exists(select 1 from public.mentoring_meetings where request_id=target and starts_at=stamp and status<>'cancelled' and id is distinct from p_id) then
      raise exception 'Sudah ada pertemuan pada waktu tersebut.'; end if;
    if p_id is null then
      insert into public.mentoring_meetings(request_id,starts_at,meeting_url,created_by)
        values(target,stamp,public.mentoring_url(p_data->>'meeting_url'),u) returning id into obj;
    else update public.mentoring_meetings set starts_at=stamp,meeting_url=public.mentoring_url(p_data->>'meeting_url'),updated_at=now() where id=p_id; end if;
  elsif p_action='meeting_complete' then
    if meeting.starts_at>now() then raise exception 'Sesi mendatang belum dapat ditandai terlaksana.'; end if;
    session_note:=public.mentoring_text(p_data,'note',2000);
    update public.mentoring_meetings set status='completed',note=session_note,completed_at=now(),completed_by=u,updated_at=now() where id=p_id;
  else update public.mentoring_meetings set status='cancelled',updated_at=now() where id=p_id;
  end if;
  insert into public.mentoring_audit(actor_id,action,object_id,details)
    values(u,p_action,obj,jsonb_strip_nulls(jsonb_build_object('request_id',target,'note',session_note)));
  return jsonb_build_object('ok',true,'id',obj);
end $$;

revoke all on function public.mentoring_close_meetings(),public.mentoring_dashboard_state(),public.mentoring_dashboard_action(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mentoring_dashboard_state(),public.mentoring_dashboard_action(text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
