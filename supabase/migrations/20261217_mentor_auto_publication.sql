-- Publish and connect the expert profile in the same transaction as final mentor approval.
-- Apply after 20261215_expert_mentoring.sql. Existing curated profiles are never matched by name/email.
begin;
create or replace function public.mentoring_publish_approved_mentor(p_mentor uuid,p_existing_expert text default null)
returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); mentor public.mentoring_mentors%rowtype;
  talent public.talent_pool%rowtype; profile public.alumni_profiles%rowtype;
  linked text; published text; created boolean:=false;
begin
  if not public.mentoring_is_admin() then raise exception 'Hanya pengelola dapat menerbitkan profil mentor.' using errcode='42501'; end if;
  select * into mentor from public.mentoring_mentors where user_id=p_mentor for update;
  if not found or mentor.status<>'approved' then raise exception 'Mentor harus lulus persetujuan akhir terlebih dahulu.'; end if;
  p_existing_expert:=nullif(trim(p_existing_expert),'');
  if length(p_existing_expert)>200 then raise exception 'Pilihan profil expert tidak valid.'; end if;
  select expert_id into linked from public.mentoring_expert_links where mentor_id=p_mentor;
  if linked is not null then
    if p_existing_expert is not null and p_existing_expert<>linked then raise exception 'Akun mentor sudah terhubung ke profil expert lain.'; end if;
    if not exists(select 1 from public.alumni_profiles where id::text=linked) then
      raise exception 'Profil expert yang terhubung sudah dihapus. Pulihkan profil tersebut sebelum menyetujui mentor.'; end if;
    return linked;
  end if;
  if p_existing_expert is not null then
    published:=p_existing_expert;
  else
    select * into talent from public.talent_pool where user_id=p_mentor;
    if not found or nullif(trim(talent.nama),'') is null then raise exception 'Lengkapi nama pada profil Talent Pool mentor terlebih dahulu.'; end if;
    -- Populate typed columns while allowing the catalog's native ID/defaults to generate normally.
    -- Private contacts, CV, verification evidence and review notes are deliberately excluded.
    profile:=jsonb_populate_record(null::public.alumni_profiles,jsonb_build_object(
      'nama',talent.nama,'angkatan',nullif(trim(talent.angkatan),''),
      'jabatan',coalesce(nullif(trim(talent.experience->0->>'role'),''),mentor.expertise),
      'tempat_kerja',coalesce(talent.experience->0->>'tempat',''),
      'deskripsi',mentor.expertise||E'\n\n'||mentor.experience,
      'foto_url',coalesce(talent.foto_url,''),'linkedin_url',coalesce(talent.linkedin_url,'')));
    insert into public.alumni_profiles(nama,angkatan,jabatan,tempat_kerja,deskripsi,foto_url,linkedin_url)
      values(profile.nama,profile.angkatan,profile.jabatan,profile.tempat_kerja,profile.deskripsi,profile.foto_url,profile.linkedin_url)
      returning id::text into published;
    created:=true;
  end if;
  -- Reuses the existing checks for unique identity links, self-requests, duplicates and pending-request routing.
  perform public.mentoring_expert_action('expert_link',p_mentor,jsonb_build_object('expert_id',published,'consent',true));
  insert into public.mentoring_audit(actor_id,action,object_id,details)
    values(u,'expert_publish',p_mentor,jsonb_build_object('expert_id',published,'created',created));
  return published;
end $$;
revoke all on function public.mentoring_publish_approved_mentor(uuid,text) from public,anon,authenticated;

do $$ declare definition text; before_sql text; after_sql text; begin
  definition:=pg_get_functiondef('public.mentoring_action(text,uuid,jsonb)'::regprocedure);
  if position('MENTOR_AUTO_PUBLICATION_V1' in definition)=0 then
    before_sql:='elsif p_action=''mentor_review'' then';
    after_sql:=$patch$elsif p_action='mentor_review' then
  -- MENTOR_AUTO_PUBLICATION_V1: lock an explicitly selected legacy expert before the mentor,
  -- matching expert_link/expert_request lock order so concurrent actions cannot deadlock.
  if nullif(trim(p_data->>'existing_expert_id'),'') is not null then
    perform pg_advisory_xact_lock(hashtextextended('mentoring-expert:'||trim(p_data->>'existing_expert_id'),0));
  end if;$patch$;
    if position(before_sql in definition)=0 then raise exception 'Versi pemeriksaan mentor tidak dikenali.'; end if;
    definition:=replace(definition,before_sql,after_sql);
    before_sql:='elsif p_action=''program_save'' then';
    after_sql:=$patch$if choice='pass' and mentor.identity_checked and mentor.expertise_checked then
    perform public.mentoring_publish_approved_mentor(p_id,p_data->>'existing_expert_id');
  end if;
 elsif p_action='program_save' then$patch$;
    if position(before_sql in definition)=0 then raise exception 'Versi publikasi mentor tidak dikenali.'; end if;
    definition:=replace(definition,before_sql,after_sql);
    execute definition;
  end if;
  definition:=pg_get_functiondef('public.mentoring_expert_state()'::regprocedure);
  if position('''automaticExpertPublicationAvailable''' in definition)=0 then
    before_sql:='''expertDirectoryAvailable'',true,';
    if position(before_sql in definition)=0 then raise exception 'Versi direktori expert tidak dikenali.'; end if;
    execute replace(definition,before_sql,'''expertDirectoryAvailable'',true,''automaticExpertPublicationAvailable'',true,');
  end if;
end $$;
notify pgrst,'reload schema';
commit;
