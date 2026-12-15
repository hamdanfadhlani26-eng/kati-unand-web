-- Apply after 20261214_mentor_dashboard.sql. No email/Auth configuration changes.
begin;
alter table public.mentoring_meetings
  add column if not exists topic text not null default '',
  add column if not exists duration_minutes integer not null default 60 check(duration_minutes between 15 and 240),
  add column if not exists location text not null default '',
  add column if not exists schedule_version integer not null default 1,
  add column if not exists response_status text not null default 'pending' check(response_status in ('pending','confirmed','change_requested')),
  add column if not exists response_note text not null default '',
  add column if not exists task_title text not null default '',
  add column if not exists task_due_at timestamptz,
  add column if not exists task_status text not null default 'none' check(task_status in ('none','open','submitted','revision','completed')),
  add column if not exists task_version integer not null default 0,
  add column if not exists progress_note text not null default '',
  add column if not exists result_url text not null default '',
  add column if not exists review_note text not null default '',
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists submission_history jsonb not null default '[]'::jsonb;

do $$ declare definition text; begin
  definition:=pg_get_functiondef('public.mentoring_dashboard_state()'::regprocedure);
  if position('''sessionWorkflowAvailable''' in definition)=0 then
    if position('''dashboardAvailable'',true,' in definition)=0 then raise exception 'Versi dashboard tidak dikenali.'; end if;
    execute replace(definition,'''dashboardAvailable'',true,','''dashboardAvailable'',true,''sessionWorkflowAvailable'',true,');
  end if;
end $$;

create or replace function public.mentoring_guard_followups() returns trigger
language plpgsql security definer set search_path='' as $$ begin
  if new.status='completed' and old.status is distinct from new.status and exists(
    select 1 from public.mentoring_meetings where request_id=new.id and task_status in ('open','submitted','revision')) then
    raise exception 'Selesaikan tinjauan seluruh tindak lanjut sebelum menutup pendampingan.';
  end if;
  return new;
end $$;
drop trigger if exists mentoring_guard_followups on public.mentoring_requests;
create trigger mentoring_guard_followups before update of status on public.mentoring_requests for each row execute function public.mentoring_guard_followups();

create or replace function public.mentoring_dashboard_action(p_action text,p_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); admin boolean:=public.mentoring_is_admin(); target uuid;
  req public.mentoring_requests%rowtype; m public.mentoring_meetings%rowtype; obj uuid:=p_id;
  stamp timestamptz; due_stamp timestamptz; minutes integer; topic_value text; place text; link text; body text; decision text; task text;
begin
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>16000 then raise exception 'Payload tidak valid.'; end if;
  if p_action is null or p_action not in ('meeting_save','meeting_complete','meeting_cancel','meeting_respond','followup_submit','followup_review') then raise exception 'Tindakan sesi tidak dikenal.'; end if;
  if p_id is not null then
    select request_id into target from public.mentoring_meetings where id=p_id;
    if not found then raise exception 'Sesi tidak ditemukan.'; end if;
  elsif p_action='meeting_save' then target:=(p_data->>'request_id')::uuid;
  else raise exception 'Pilih sesi.'; end if;
  -- Same lock order as cancellation/completion and other schedule writes.
  select * into req from public.mentoring_requests where id=target for update;
  if not found then raise exception 'Pendampingan tidak ditemukan.'; end if;
  if p_action in ('meeting_respond','followup_submit') then
    if req.participant_id<>u then raise exception 'Hanya mentee terkait dapat merespons atau mengirim hasil.' using errcode='42501'; end if;
  elsif req.mentor_id<>u and not admin then raise exception 'Hanya mentor terkait atau pengelola dapat mengatur dan meninjau sesi.' using errcode='42501'; end if;
  if req.status<>'accepted' then raise exception 'Pendampingan belum aktif atau sudah ditutup.'; end if;
  if p_id is not null then select * into m from public.mentoring_meetings where id=p_id for update; end if;
  if p_action in ('meeting_save','meeting_complete','meeting_cancel','meeting_respond') and p_id is not null then
    if m.status<>'scheduled' then raise exception 'Sesi sudah selesai atau dibatalkan.'; end if;
    if (p_data->>'schedule_version')::integer is distinct from m.schedule_version then raise exception 'Jadwal berubah. Muat ulang sebelum melanjutkan.'; end if;
  end if;
  if p_action='meeting_save' then
    stamp:=(p_data->>'starts_at')::timestamptz;
    if stamp is null or not isfinite(stamp) then raise exception 'Isi tanggal dan jam pertemuan.'; end if;
    topic_value:=public.mentoring_text(p_data,'topic',200);
    minutes:=(p_data->>'duration_minutes')::integer;
    if minutes is null or minutes<15 or minutes>240 then raise exception 'Durasi harus 15 sampai 240 menit.'; end if;
    place:=left(trim(coalesce(p_data->>'location','')),500);
    link:=public.mentoring_url(p_data->>'meeting_url');
    if place='' and link='' then raise exception 'Isi tempat atau tautan pertemuan.'; end if;
    if exists(select 1 from public.mentoring_meetings where request_id=target and starts_at=stamp and status<>'cancelled' and id is distinct from p_id) then raise exception 'Sudah ada pertemuan pada waktu tersebut.'; end if;
    if p_id is null then
      insert into public.mentoring_meetings(request_id,starts_at,meeting_url,created_by,topic,duration_minutes,location)
        values(target,stamp,link,u,topic_value,minutes,place) returning id into obj;
    else
      update public.mentoring_meetings set starts_at=stamp,meeting_url=link,topic=topic_value,duration_minutes=minutes,location=place,
        schedule_version=schedule_version+1,response_status='pending',response_note='',updated_at=now() where id=p_id;
    end if;
  elsif p_action='meeting_respond' then
    decision:=p_data->>'decision';
    if decision is null or decision not in ('confirmed','change_requested') then raise exception 'Pilih konfirmasi hadir atau minta perubahan.'; end if;
    body:=case when decision='change_requested' then public.mentoring_text(p_data,'note',1000) else left(trim(coalesce(p_data->>'note','')),1000) end;
    update public.mentoring_meetings set response_status=decision,response_note=body,updated_at=now() where id=p_id;
  elsif p_action='meeting_complete' then
    if m.starts_at>now() then raise exception 'Sesi mendatang belum dapat ditandai terlaksana.'; end if;
    if m.response_status<>'confirmed' then raise exception 'Mentee perlu mengonfirmasi jadwal sebelum sesi dicatat terlaksana.'; end if;
    body:=public.mentoring_text(p_data,'note',2000); task:=public.mentoring_text(p_data,'task_title',1000);
    due_stamp:=(p_data->>'task_due_at')::timestamptz;
    if due_stamp is null or not isfinite(due_stamp) or due_stamp<m.starts_at then raise exception 'Isi tenggat tindak lanjut setelah waktu sesi.'; end if;
    update public.mentoring_meetings set status='completed',note=body,completed_at=now(),completed_by=u,
      task_title=task,task_due_at=due_stamp,task_status='open',task_version=1,updated_at=now() where id=p_id;
  elsif p_action='meeting_cancel' then
    update public.mentoring_meetings set status='cancelled',updated_at=now() where id=p_id;
  else
    if m.status<>'completed' or m.task_status='none' then raise exception 'Sesi belum memiliki tindak lanjut.'; end if;
    if (p_data->>'task_version')::integer is distinct from m.task_version then raise exception 'Tindak lanjut berubah. Muat ulang sebelum melanjutkan.'; end if;
    body:=public.mentoring_text(p_data,'note',2000);
    if p_action='followup_submit' then
      if m.task_status not in ('open','revision') then raise exception 'Hasil sudah dikirim atau tindak lanjut sudah selesai.'; end if;
      link:=public.mentoring_url(p_data->>'result_url');
      update public.mentoring_meetings set task_status='submitted',progress_note=body,result_url=link,submitted_at=now(),task_version=task_version+1,
        submission_history=submission_history||jsonb_build_array(jsonb_build_object('type','submission','at',now(),'note',body,'url',link)),updated_at=now() where id=p_id;
    else
      if m.task_status<>'submitted' then raise exception 'Belum ada hasil yang menunggu tinjauan.'; end if;
      decision:=p_data->>'decision';
      if decision is null or decision not in ('completed','revision') then raise exception 'Pilih selesai atau perlu perbaikan.'; end if;
      update public.mentoring_meetings set task_status=decision,review_note=body,reviewed_at=now(),task_version=task_version+1,
        submission_history=submission_history||jsonb_build_array(jsonb_build_object('type','review','at',now(),'note',body,'decision',decision)),updated_at=now() where id=p_id;
    end if;
  end if;
  insert into public.mentoring_audit(actor_id,action,object_id,details) values(u,p_action,obj,jsonb_strip_nulls(jsonb_build_object('request_id',target,'note',body,'decision',decision)));
  return jsonb_build_object('ok',true,'id',obj);
end $$;
revoke all on function public.mentoring_guard_followups(),public.mentoring_dashboard_action(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mentoring_dashboard_action(text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
